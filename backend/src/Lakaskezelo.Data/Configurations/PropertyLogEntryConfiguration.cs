using Lakaskezelo.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Lakaskezelo.Data.Configurations;

public class PropertyLogEntryConfiguration : IEntityTypeConfiguration<PropertyLogEntry>
{
    public void Configure(EntityTypeBuilder<PropertyLogEntry> builder)
    {
        builder.HasKey(e => e.Id);
        builder.Property(e => e.Category).IsRequired().HasMaxLength(60);
        builder.Property(e => e.Title).IsRequired().HasMaxLength(200);
        builder.Property(e => e.Note).HasMaxLength(1000);
        builder.HasOne(e => e.Property).WithMany().HasForeignKey(e => e.PropertyId).OnDelete(DeleteBehavior.Cascade);
        builder.HasIndex(e => new { e.PropertyId, e.Date });
    }
}
