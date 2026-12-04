// backend/Swapka.Api/Data/AppDbContext.cs
using Microsoft.EntityFrameworkCore;
using Swapka.Api.Models;

namespace Swapka.Api.Data
{
    public class AppDbContext : DbContext
    {
        public AppDbContext(DbContextOptions<AppDbContext> options) : base(options)
        {
        }

        public DbSet<Ad> Ads { get; set; }

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);
            
            //// Добавим немного тестовых данных при первом запуске
            //modelBuilder.Entity<Ad>().HasData(
            //    new Ad 
            //    { 
            //        Id = 1, 
            //        Title = "iPhone 13 Pro", 
            //        Price = "65 000 ₽", 
            //        City = "Москва", 
            //        Category = "Электроника",
            //        Description = "Отличное состояние, полный комплект.",
            //        UserId = 12345,
            //        UserName = "Test User",
            //        CreatedAt = DateTime.UtcNow
            //    },
            //    new Ad 
            //    { 
            //        Id = 2, 
            //        Title = "Скейтборд профессиональный", 
            //        Price = "5 500 ₽", 
            //        City = "Санкт-Петербург", 
            //        Category = "Спорт",
            //        Description = "Новый, не катаный.",
            //        UserId = 67890,
            //        UserName = "Skater Boy",
            //        CreatedAt = DateTime.UtcNow.AddDays(-1)
            //    }
            //);
        }
    }
} 
