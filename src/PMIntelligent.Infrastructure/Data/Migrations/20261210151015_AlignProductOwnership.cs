using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PMIntelligent.Infrastructure.Data.Migrations
{
    /// <inheritdoc />
    public partial class AlignProductOwnership : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder) =>
            SetDeleteBehavior(migrationBuilder, ReferentialAction.Cascade);

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder) =>
            SetDeleteBehavior(migrationBuilder, ReferentialAction.NoAction);

        private static void SetDeleteBehavior(MigrationBuilder migrationBuilder, ReferentialAction onDelete)
        {
            foreach (string table in new[] { "github_connections", "product_memberships" })
            {
                string constraint = $"{table}_product_id_fkey";
                _ = migrationBuilder.DropForeignKey(constraint, table);
                _ = migrationBuilder.AddForeignKey(
                    name: constraint,
                    table: table,
                    column: "product_id",
                    principalTable: "products",
                    principalColumn: "id",
                    onDelete: onDelete);
            }
        }
    }
}
