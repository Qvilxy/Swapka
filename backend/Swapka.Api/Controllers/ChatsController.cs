using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Swapka.Api.Data;

namespace Swapka.Api.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class ChatsController : ControllerBase
    {
        private readonly AppDbContext _db;

        public ChatsController(AppDbContext db)
        {
            _db = db;
        }

        [HttpGet("user/{userId:long}")]
        public async Task<IActionResult> GetUserChats(long userId)
        {
            var chats = await _db.Chats
                .Where(c => c.BuyerId == userId || c.SellerId == userId)
                .OrderByDescending(c => c.UpdatedAt)
                .ToListAsync();

            var result = new List<object>();

            foreach (var chat in chats)
            {
                long otherId = chat.BuyerId == userId ? chat.SellerId : chat.BuyerId;

                var other = await _db.Users.FindAsync(otherId);
                var ad = await _db.Ads.FirstOrDefaultAsync(a => a.Id == chat.AdId);

                string name = other?.Name;
                if (string.IsNullOrWhiteSpace(name) && ad != null && ad.UserId == otherId)
                    name = ad.UserName;
                if (string.IsNullOrWhiteSpace(name))
                    name = $"Пользователь {otherId}";

                string? photo = !string.IsNullOrWhiteSpace(other?.PhotoData)
                    ? other.PhotoData
                    : other?.Photo;

                string? username = other?.Username;
                if (string.IsNullOrWhiteSpace(username) && ad != null && ad.UserId == otherId)
                    username = ad.UserUsername;

                var messages = await _db.Messages
                    .Where(m => m.ChatId == chat.Id)
                    .OrderBy(m => m.Timestamp)
                    .ToListAsync();

                var lastRead = chat.BuyerId == userId ? chat.BuyerLastRead : chat.SellerLastRead;
                int unread = messages.Count(m => m.SenderId != userId && m.Timestamp > lastRead);

                result.Add(new
                {
                    id = chat.Id,
                    adId = chat.AdId,
                    adTitle = ad?.Title,
                    buyerId = chat.BuyerId,
                    sellerId = chat.SellerId,
                    updatedAt = chat.UpdatedAt,
                    otherUserId = otherId,
                    otherUserName = name,
                    otherUserUsername = username,
                    otherUserPhoto = photo,
                    otherUserLastSeen = other?.LastSeen,
                    otherUserIsOnline = other?.IsOnline ?? false,
                    unreadCount = unread,
                    messages = messages.Select(m => new
                    {
                        id = m.Id,
                        chatId = m.ChatId,
                        senderId = m.SenderId,
                        text = m.Text,
                        image = m.Image,
                        timestamp = m.Timestamp,
                        edited = m.Edited
                    })
                });
            }

            return Ok(result);
        }

        [HttpGet("{chatId:int}/messages")]
        public async Task<IActionResult> GetMessages(int chatId)
        {
            var messages = await _db.Messages
                .Where(m => m.ChatId == chatId)
                .OrderBy(m => m.Timestamp)
                .Select(m => new
                {
                    id = m.Id,
                    chatId = m.ChatId,
                    senderId = m.SenderId,
                    text = m.Text,
                    image = m.Image,
                    timestamp = m.Timestamp,
                    edited = m.Edited
                })
                .ToListAsync();

            return Ok(messages);
        }

        [HttpPost("{chatId:int}/read")]
        public async Task<IActionResult> MarkRead(int chatId, [FromQuery] long userId)
        {
            var chat = await _db.Chats.FindAsync(chatId);
            if (chat == null) return NotFound();

            if (chat.BuyerId == userId) chat.BuyerLastRead = DateTime.UtcNow;
            else if (chat.SellerId == userId) chat.SellerLastRead = DateTime.UtcNow;

            await _db.SaveChangesAsync();
            return NoContent();
        }

        [HttpGet("presence/{userId:long}")]
        public async Task<IActionResult> GetPresence(long userId)
        {
            var user = await _db.Users.FindAsync(userId);
            if (user == null) return Ok(new { isOnline = false, lastSeen = (DateTime?)null });
            return Ok(new { isOnline = user.IsOnline, lastSeen = user.LastSeen });
        }

        // одноразовая чистка дублей, оставшихся от старой схемы
        [HttpPost("cleanup-duplicates")]
        public async Task<IActionResult> CleanupDuplicates()
        {
            var groups = await _db.Chats
                .GroupBy(c => new { c.AdId, c.BuyerId, c.SellerId })
                .Where(g => g.Count() > 1)
                .ToListAsync();

            int removed = 0;

            foreach (var g in groups)
            {
                var ordered = g.OrderBy(c => c.Id).ToList();
                foreach (var dup in ordered.Skip(1))
                {
                    _db.Chats.Remove(dup);
                    removed++;
                }
            }

            await _db.SaveChangesAsync();
            return Ok(new { removed });
        }
    }
}