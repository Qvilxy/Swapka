using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Swapka.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddUserPhotoData : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "PhotoData",
                table: "Users",
                type: "TEXT",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "PhotoData",
                table: "Users");
        }
    }
}
