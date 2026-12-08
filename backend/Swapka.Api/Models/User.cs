using System;
using System.ComponentModel.DataAnnotations;

namespace Swapka.Api.Models
{
    public class User
    {
        [Key]
        public long Id { get; set; }

        public string? Name { get; set; }
        public string? Username { get; set; }

        // внешний URL (Telegram)
        public string? Photo { get; set; }

        // base64 загруженного аватара — приоритетнее внешнего URL
        public string? PhotoData { get; set; }

        // Telegram chat_id для push-уведомлений через бота
        public long? TelegramChatId { get; set; }

        public DateTime LastSeen { get; set; } = DateTime.UtcNow;
        public bool IsOnline { get; set; } = false;
    }
}