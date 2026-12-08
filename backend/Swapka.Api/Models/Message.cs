using System;
using System.Collections.Generic;
using System.Text.Json.Serialization;

namespace Swapka.Api.Models
{
    public class Chat
    {
        public int Id { get; set; }
        public int AdId { get; set; }

        public long BuyerId { get; set; }
        public long SellerId { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

        public DateTime BuyerLastRead { get; set; } = DateTime.MinValue;
        public DateTime SellerLastRead { get; set; } = DateTime.MinValue;

        [JsonIgnore]
        public ICollection<Message> Messages { get; set; } = new List<Message>();
    }

    public class Message
    {
        public int Id { get; set; }
        public int ChatId { get; set; }

        public long SenderId { get; set; }

        public string? Text { get; set; }
        public string? Image { get; set; }

        public DateTime Timestamp { get; set; } = DateTime.UtcNow;

        public bool IsRead { get; set; } = false;
        public bool IsDelivered { get; set; } = false;
        public bool Edited { get; set; } = false;

        // Ответ на сообщение
        public int? ReplyToId { get; set; }
        public string? ReplyToText { get; set; }
        public string? ReplyToName { get; set; }
        public bool ReplyToIsImage { get; set; } = false;

        [JsonIgnore]
        public Chat? Chat { get; set; }
    }
}