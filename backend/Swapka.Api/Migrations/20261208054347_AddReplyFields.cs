using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Swapka.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddReplyFields : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "ReplyToId",
                table: "Messages",
                type: "INTEGER",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "ReplyToIsImage",
                table: "Messages",
                type: "INTEGER",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "ReplyToName",
                table: "Messages",
                type: "TEXT",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ReplyToText",
                table: "Messages",
                type: "TEXT",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "ReplyToId",
                table: "Messages");

            migrationBuilder.DropColumn(
                name: "ReplyToIsImage",
                table: "Messages");

            migrationBuilder.DropColumn(
                name: "ReplyToName",
                table: "Messages");

            migrationBuilder.DropColumn(
                name: "ReplyToText",
                table: "Messages");
        }
    }
}
