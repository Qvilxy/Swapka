using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Swapka.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddUserPhotoToAd : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "UserPhoto",
                table: "Ads",
                type: "TEXT",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "UserPhoto",
                table: "Ads");
        }
    }
}
