using System.Net;
using Amazon;
using Amazon.Runtime;
using Amazon.S3;
using Amazon.S3.Model;
using Lakaskezelo.Api.Settings;

namespace Lakaskezelo.Api.Storage;

// A számla-PDF-ek és a feltöltött dokumentumok tárhelye (Amazon S3) — platform-szintű: a bucket neve és régiója a Platform admin
// felületen állítható (az üzemeltető AppSettings sora), a cégek PDF-jei a companies/{cégId}/ előtag
// alatt vannak. A hozzáférést az AWS EC2-n a géphez rendelt IAM-szerep adja; gépszerepkör nélküli szerveren (pl. VPS)
// a környezeti változókból jövő, csak erre a tárolóra szóló kulcs (S3__AccessKeyId, S3__SecretAccessKey — a .env-ből,
// ld. deploy/docker-compose.yml). Ha a kulcs üres, az AWS SDK alapértelmezett hitelesítési lánca dönt (gépszerepkör).
public class S3InvoiceStorage(AppSettingsService settingsService, IConfiguration configuration)
{
    private const string DefaultRegion = "eu-central-1";

    public async Task<bool> IsConfiguredAsync(CancellationToken ct = default) =>
        !string.IsNullOrWhiteSpace((await settingsService.GetPlatformAsync(ct)).S3BucketName);

    public async Task UploadAsync(string key, byte[] content, string contentType, CancellationToken ct = default)
    {
        var (client, bucket) = await CreateClientAsync(ct);
        using (client)
        using (var stream = new MemoryStream(content))
        {
            await client.PutObjectAsync(new PutObjectRequest
            {
                BucketName = bucket,
                Key = key,
                InputStream = stream,
                ContentType = contentType,
            }, ct);
        }
    }

    // null, ha az objektum nem létezik (pl. a feltöltés annak idején nem sikerült).
    public async Task<byte[]?> DownloadAsync(string key, CancellationToken ct = default)
    {
        var (client, bucket) = await CreateClientAsync(ct);
        using (client)
        {
            try
            {
                using var response = await client.GetObjectAsync(bucket, key, ct);
                using var buffer = new MemoryStream();
                await response.ResponseStream.CopyToAsync(buffer, ct);
                return buffer.ToArray();
            }
            catch (AmazonS3Exception ex) when (ex.StatusCode == HttpStatusCode.NotFound)
            {
                return null;
            }
        }
    }

    public async Task DeleteAsync(string key, CancellationToken ct = default)
    {
        var (client, bucket) = await CreateClientAsync(ct);
        using (client)
        {
            await client.DeleteObjectAsync(bucket, key, ct);
        }
    }

    // Egy próba-objektum feltöltése és törlése — a Beállítások oldal "Kapcsolat tesztelése" gombja.
    public async Task<(bool Success, string? Error)> TestConnectionAsync(CancellationToken ct = default)
    {
        if (!await IsConfiguredAsync(ct)) return (false, "Nincs megadva S3 bucket.");
        try
        {
            var key = $"_kapcsolat-teszt/{Guid.NewGuid():N}.txt";
            await UploadAsync(key, "ok"u8.ToArray(), "text/plain", ct);
            var (client, bucket) = await CreateClientAsync(ct);
            using (client)
            {
                await client.DeleteObjectAsync(bucket, key, ct);
            }
            return (true, null);
        }
        catch (Exception ex)
        {
            return (false, ex.Message);
        }
    }

    private async Task<(AmazonS3Client Client, string Bucket)> CreateClientAsync(CancellationToken ct)
    {
        var settings = await settingsService.GetPlatformAsync(ct);
        if (string.IsNullOrWhiteSpace(settings.S3BucketName))
        {
            throw new InvalidOperationException("Nincs megadva S3 bucket (Platform admin → E-mail és tárhely).");
        }
        var region = string.IsNullOrWhiteSpace(settings.S3Region) ? DefaultRegion : settings.S3Region.Trim();
        var endpoint = RegionEndpoint.GetBySystemName(region);
        var accessKey = configuration["S3:AccessKeyId"];
        var secretKey = configuration["S3:SecretAccessKey"];
        var client = !string.IsNullOrWhiteSpace(accessKey) && !string.IsNullOrWhiteSpace(secretKey)
            ? new AmazonS3Client(new BasicAWSCredentials(accessKey.Trim(), secretKey.Trim()), endpoint)
            : new AmazonS3Client(endpoint);
        return (client, settings.S3BucketName.Trim());
    }
}
