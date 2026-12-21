using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace Retirada.Banco.Migracoes;

/// <summary>ADR-017: remove a chave PIX, o resgate e a reserva de crédito. Para se houver linhas nessas tabelas.</summary>
[DbContext(typeof(MigracaoDbContext))]
[Migration("20261216230000_RemoveResgatePix")]
public sealed class RemoveResgatePix : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder) =>
        migrationBuilder.Sql(Scripts.Ler("0012_remove_resgate_pix.sql"));

    // Sem volta: as tabelas só existiam para o PIX do Asaas, que saiu do projeto.
    protected override void Down(MigrationBuilder migrationBuilder) =>
        throw new NotSupportedException("A remoção do resgate por PIX (ADR-017) não tem volta. Restaure um backup, se precisar.");
}
