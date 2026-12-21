using Lakaskezelo.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Lakaskezelo.Data.Configurations;

public class CompanyConfiguration : IEntityTypeConfiguration<Company>
{
    public void Configure(EntityTypeBuilder<Company> builder)
    {
        builder.HasKey(c => c.Id);
        builder.Property(c => c.TermsVersion).HasMaxLength(20);
        builder.Property(c => c.Name).IsRequired().HasMaxLength(200);
        builder.Property(c => c.ContactAddress).HasMaxLength(300);
        builder.Property(c => c.ContactPhone).HasMaxLength(40);
        // Az első cég: a SaaS előtti adatok ide kerülnek (CompanyTenancy migráció).
        builder.HasData(new Company
        {
            Id = Company.DefaultCompanyId,
            Name = "Alapértelmezett cég",
            CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc),
        });
    }
}
