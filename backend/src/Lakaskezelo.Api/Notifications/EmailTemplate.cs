using System.Net;

namespace Lakaskezelo.Api.Notifications;

// Az e-mail sablon minden kimenő levélhez, az alkalmazás arculatával: szürke háttéren fehér kártya vékony kobalt
// felső csíkkal, fölötte a házas logó és a „Lakáskezelő” felirat, Poppins betű (ahol a levelezőprogram nem tölti be,
// ott rendszerbetű), 4 px-es sarkok. Sima inline-stílusú HTML táblázatokkal: a levelezőprogramok a külső CSS-t és a
// JS-t figyelmen kívül hagyják, az Outlook desktop (Word-motor) pedig csak táblázatos elrendezést kezel jól.
public static class EmailTemplate
{
    private const string AccentColor = "#1D3FA6";
    private const string Ink = "#18181B";
    private const string Text = "#3F4657";
    private const string Muted = "#8A93A6";
    private const string Page = "#F3F4F7";
    private const string Font = "'Poppins','Segoe UI',Roboto,Helvetica,Arial,sans-serif";

    // A logó (assets/email/logo.png) teljes címe a Frontend:BaseUrl alatt; induláskor állítja be a Program.cs.
    // Ha nincs beállítva, a fejlécben csak a felirat áll.
    public static string? LogoUrl { get; set; }

    public static string Render(string preheader, string heading, string bodyHtml, (string Text, string Url)? cta = null)
    {
        // Az Outlook desktop figyelmen kívül hagyja a padding/display:inline-block stílusokat egy sima <a>-n — ezért
        // táblázat-alapú gomb (a padding a <td>-n, bgcolor attribútum a background style mellett, a szöveg külön
        // <span>-ben explicit fehér színnel). A lekerekítést az Outlook nem rajzolja ki, ott szögletes marad.
        var ctaHtml = cta is { } c ? $"""
            <tr>
              <td style="padding:22px 32px 4px;">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td align="center" bgcolor="{AccentColor}" style="background:{AccentColor};border-radius:4px;padding:12px 26px;">
                      <a href="{c.Url}" style="text-decoration:none;"><span style="font-family:{Font};font-weight:600;font-size:14px;color:#ffffff;">{WebUtility.HtmlEncode(c.Text)}</span></a>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            """ : "";

        var logoHtml = string.IsNullOrWhiteSpace(LogoUrl) ? "" :
            $"""<td style="padding-right:10px;"><img src="{WebUtility.HtmlEncode(LogoUrl)}" width="32" height="32" alt="" style="display:block;border:0;"></td>""";

        return $"""
            <!DOCTYPE html>
            <html lang="hu">
            <head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Lakáskezelő</title>
            <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;600&display=swap" rel="stylesheet"></head>
            <body style="margin:0;padding:0;background:{Page};font-family:{Font};">
              <span style="display:none;font-size:1px;color:{Page};line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">{WebUtility.HtmlEncode(preheader)}</span>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="{Page}" style="background:{Page};padding:32px 16px;">
                <tr><td align="center">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
                    <tr><td style="padding:0 4px 16px;">
                      <table role="presentation" cellpadding="0" cellspacing="0"><tr>{logoHtml}<td style="font-family:{Font};font-size:18px;font-weight:600;color:{Ink};">Lakáskezelő</td></tr></table>
                    </td></tr>
                    <tr><td bgcolor="#ffffff" style="background:#ffffff;border-radius:4px;border-top:4px solid {AccentColor};">
                      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                        <tr>
                          <td style="padding:30px 32px 6px;">
                            <h1 style="margin:0 0 18px;font-family:{Font};font-size:20px;font-weight:600;color:{Ink};">{WebUtility.HtmlEncode(heading)}</h1>
                            <div style="font-family:{Font};font-size:14px;line-height:1.65;color:{Text};">{bodyHtml}</div>
                          </td>
                        </tr>
                        {ctaHtml}
                        <tr><td style="height:26px;font-size:0;line-height:0;">&nbsp;</td></tr>
                      </table>
                    </td></tr>
                    <tr><td align="center" style="padding:16px 4px 0;font-family:{Font};font-size:11.5px;line-height:1.6;color:{Muted};">Ezt az üzenetet a Lakáskezelő rendszer küldte automatikusan.</td></tr>
                  </table>
                </td></tr>
              </table>
            </body>
            </html>
            """;
    }

    // Egy ismétlődő értesítés (havi számla, rezsi emlékeztető) minden alkalommal ugyanazt a
    // tárgyat használná — időbélyeg nélkül a levelezőprogramok (Gmail stb.) egyetlen szálba
    // vonnák össze őket, és minden korábbi a legújabb alá tűnne el.
    public static string UniqueSubject(string subject) => $"{subject} · {DateTime.UtcNow:yyyy.MM.dd. HH:mm:ss}";
}
