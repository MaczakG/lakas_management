using Lakaskezelo.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Lakaskezelo.Data.Configurations;

public class ExpenseConfiguration : IEntityTypeConfiguration<Expense>
{
    public void Configure(EntityTypeBuilder<Expense> builder)
    {
        builder.HasKey(e => e.Id);
        builder.Property(e => e.Category).IsRequired().HasMaxLength(60);
        builder.Property(e => e.Amount).HasColumnType("numeric(12,2)");
        builder.Property(e => e.Note).HasMaxLength(500);
        builder.Ignore(e => e.Deductible);
        builder.HasOne(e => e.Property).WithMany().HasForeignKey(e => e.PropertyId).OnDelete(DeleteBehavior.Cascade);
        builder.HasIndex(e => new { e.PropertyId, e.Date });
    }
}
