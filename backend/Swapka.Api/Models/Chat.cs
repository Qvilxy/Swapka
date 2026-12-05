using System;
using System.Collections.Generic;
using System.Text.Json.Serialization;

namespace Swapka.Api.Models
{
    public class Chat
    {
        public int Id { get; set; }
        public int AdId { get; set; }

        // long — Telegram ID не влезает в int
        public long BuyerId { get; set; }
        public long SellerId { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

        public DateTime BuyerLastRead { get; set; } = DateTime.MinValue;
        public DateTime SellerLastRead { get; set; } = DateTime.MinValue;

        [JsonIgnore]
        public ICollection<Message> Messages { get; set; } = new List<Message>();
    }
}