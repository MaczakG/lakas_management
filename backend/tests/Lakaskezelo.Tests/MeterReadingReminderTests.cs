using Lakaskezelo.Api.MeterReading;
using Lakaskezelo.Domain.Entities;

namespace Lakaskezelo.Tests;

public class MeterReadingReminderTests
{
    private static readonly DateOnly Today = new(2026, 12, 21);

    [Fact]
    public void No_frequency_means_no_reminder()
    {
        Assert.Empty(MeterReadingReminderService.DueMeterNames(new Property(), Today));
    }

    [Fact]
    public void First_reminder_is_due_right_after_setting_the_frequency()
    {
        var p = new Property { GasReadingDays = 30 };
        Assert.Equal(["Gázóra"], MeterReadingReminderService.DueMeterNames(p, Today));
    }

    [Theory]
    [InlineData(30, 29, false)]
    [InlineData(30, 30, true)]
    [InlineData(90, 60, false)]
    [InlineData(90, 90, true)]
    public void Next_reminder_follows_the_frequency(int days, int sinceLast, bool due)
    {
        var p = new Property { WaterReadingDays = days, WaterReadingSentOn = Today.AddDays(-sinceLast) };
        Assert.Equal(due, MeterReadingReminderService.DueMeterNames(p, Today).Contains("Vízóra"));
    }

    [Fact]
    public void Email_lists_due_meters_with_serial_and_asks_for_reply()
    {
        var (subject, html, text) = MeterReadingReminderService.Content("Teszt Elek", "A21", [("Villanyóra", "ABC-123"), ("Vízóra", null)]);
        Assert.Equal("Mérőóra-leolvasás – A21", subject);
        Assert.Contains("Kedves Teszt Elek!", text);
        Assert.Contains("válaszolj erre a levélre", text);
        Assert.Contains("Villanyóra (gyári szám: ABC-123)", text);
        Assert.Contains("\nVízóra\n", text);
        Assert.Contains("ABC-123", html); // a HTML-ben az ékezetek entitásként szerepelnek
    }
}
