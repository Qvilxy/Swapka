using System;
using System.ComponentModel.DataAnnotations;

namespace Swapka.Api.Models
{
    public class Ad
    {
        [Key]
        public int Id { get; set; }

        [Required]
        [MaxLength(100)]
        public string Title { get; set; } = string.Empty;

        [Required]
        [MaxLength(50)]
        public string Price { get; set; } = string.Empty;

        [Required]
        [MaxLength(100)]
        public string City { get; set; } = string.Empty;

        [MaxLength(50)]
        public string? Category { get; set; }

        [MaxLength(250)]
        public string? Description { get; set; }

        // JSON-строка с массивом base64 или URL
        public string? Photos { get; set; }

        public long UserId { get; set; }

        [MaxLength(100)]
        public string? UserName { get; set; }

        [MaxLength(100)]
        public string? UserUsername { get; set; }

        // Аватар продавца (base64 или URL)
        public string? UserPhoto { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}