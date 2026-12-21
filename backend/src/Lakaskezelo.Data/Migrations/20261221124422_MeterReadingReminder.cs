using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Lakaskezelo.Data.Migrations
{
    /// <inheritdoc />
    public partial class MeterReadingReminder : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "ElectricityReadingDays",
                table: "Properties",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "ElectricityReadingSentOn",
                table: "Properties",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "GasReadingDays",
                table: "Properties",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "GasReadingSentOn",
                table: "Properties",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "WaterReadingDays",
                table: "Properties",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "WaterReadingSentOn",
                table: "Properties",
                type: "date",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "ElectricityReadingDays",
                table: "Properties");

            migrationBuilder.DropColumn(
                name: "ElectricityReadingSentOn",
                table: "Properties");

            migrationBuilder.DropColumn(
                name: "GasReadingDays",
                table: "Properties");

            migrationBuilder.DropColumn(
                name: "GasReadingSentOn",
                table: "Properties");

            migrationBuilder.DropColumn(
                name: "WaterReadingDays",
                table: "Properties");

            migrationBuilder.DropColumn(
                name: "WaterReadingSentOn",
                table: "Properties");
        }
    }
}
