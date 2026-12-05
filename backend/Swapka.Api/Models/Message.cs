using System;
using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace Swapka.Api.Models
{
    public class Message
    {
        [Key]
        public int Id { get; set; }

        public int ChatId { get; set; }
        public long SenderId { get; set; }

        public string? Text { get; set; } = string.Empty;
        public string? Image { get; set; }

        public DateTime Timestamp { get; set; } = DateTime.UtcNow;
        public bool IsRead { get; set; } = false;
        public bool Edited { get; set; } = false;

        [JsonIgnore]
        public Chat? Chat { get; set; }
    }
}