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
        private static readonly SemaphoreSlim _writeLock = new(1, 1);

        public ChatsController(AppDbContext db)
        {
            _db = db;
        }

        private async Task SaveWithRetryAsync(int attempts = 4)
        {
            await _writeLock.WaitAsync();
            try
            {
                for (int i = 0; i < attempts; i++)
                {
                    try
                    {
                        await _db.SaveChangesAsync();
                        return;
                    }
                    catch (Exception) when (i < attempts - 1)
                    {
                        await Task.Delay(120 * (i + 1));
                    }
                }
                await _db.SaveChangesAsync();
            }
            finally
            {
                _writeLock.Release();
            }
        }

        // ---------- СПИСОК ЧАТОВ ПОЛЬЗОВАТЕЛЯ ----------

        [HttpGet("user/{userId:long}")]
        public async Task<IActionResult> GetUserChats(long userId)
        {
            var chats = await _db.Chats
                .AsNoTracking()
                .Where(c => c.BuyerId == userId || c.SellerId == userId)
                .OrderByDescending(c => c.UpdatedAt)
                .ToListAsync();

            if (chats.Count == 0) return Ok(new List<object>());

            var otherIds = chats
                .Select(c => c.BuyerId == userId ? c.SellerId : c.BuyerId)
                .Distinct()
                .ToList();

            var adIds = chats.Select(c => c.AdId).Distinct().ToList();

            var users = await _db.Users
                .AsNoTracking()
                .Where(u => otherIds.Contains(u.Id))
                .ToDictionaryAsync(u => u.Id);

            var ads = await _db.Ads
                .AsNoTracking()
                .Where(a => adIds.Contains(a.Id))
                .ToDictionaryAsync(a => a.Id);

            var chatIds = chats.Select(c => c.Id).ToList();

            var allMessages = await _db.Messages
                .AsNoTracking()
                .Where(m => chatIds.Contains(m.ChatId))
                .OrderBy(m => m.Timestamp)
                .ToListAsync();

            var messagesByChat = allMessages
                .GroupBy(m => m.ChatId)
                .ToDictionary(g => g.Key, g => g.ToList());

            var result = new List<object>();

            foreach (var chat in chats)
            {
                long otherId = chat.BuyerId == userId ? chat.SellerId : chat.BuyerId;

                users.TryGetValue(otherId, out var other);
                ads.TryGetValue(chat.AdId, out var ad);

                string? name = other?.Name;
                if (string.IsNullOrWhiteSpace(name) && ad != null && ad.UserId == otherId)
                    name = ad.UserName;
                if (string.IsNullOrWhiteSpace(name))
                    name = $"Пользователь {otherId}";

                string? photo = !string.IsNullOrWhiteSpace(other?.PhotoData)
                    ? other.PhotoData
                    : other?.Photo;

                if (string.IsNullOrWhiteSpace(photo) && ad != null && ad.UserId == otherId)
                    photo = ad.UserPhoto;

                string? username = other?.Username;
                if (string.IsNullOrWhiteSpace(username) && ad != null && ad.UserId == otherId)
                    username = ad.UserUsername;

                messagesByChat.TryGetValue(chat.Id, out var messages);
                messages ??= new List<Models.Message>();

                var myLastRead = chat.BuyerId == userId ? chat.BuyerLastRead : chat.SellerLastRead;
                int unread = messages.Count(m => m.SenderId != userId && m.Timestamp > myLastRead);

                result.Add(new
                {
                    id = chat.Id,
                    adId = chat.AdId,
                    adTitle = ad?.Title,
                    buyerId = chat.BuyerId,
                    sellerId = chat.SellerId,
                    createdAt = chat.CreatedAt,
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
                        edited = m.Edited,
                        isRead = m.IsRead,
                        isDelivered = m.IsDelivered,
                        replyToId = m.ReplyToId,
                        replyToText = m.ReplyToText,
                        replyToName = m.ReplyToName,
                        replyToIsImage = m.ReplyToIsImage
                    })
                });
            }

            return Ok(result);
        }

        // ---------- МЕТАДАННЫЕ ЧАТА ----------

        [HttpGet("{chatId:int}/meta")]
        public async Task<IActionResult> GetChatMeta(int chatId)
        {
            var chat = await _db.Chats.AsNoTracking().FirstOrDefaultAsync(c => c.Id == chatId);
            if (chat == null) return NotFound();

            var ad = await _db.Ads.AsNoTracking().FirstOrDefaultAsync(a => a.Id == chat.AdId);

            return Ok(new
            {
                id = chat.Id,
                adId = chat.AdId,
                adTitle = ad?.Title ?? "объявление",
                buyerId = chat.BuyerId,
                sellerId = chat.SellerId,
                createdAt = chat.CreatedAt,
                updatedAt = chat.UpdatedAt
            });
        }

        // ---------- СООБЩЕНИЯ ЧАТА ----------

        [HttpGet("{chatId:int}/messages")]
        public async Task<IActionResult> GetMessages(int chatId)
        {
            var messages = await _db.Messages
                .AsNoTracking()
                .Where(m => m.ChatId == chatId)
                .OrderBy(m => m.Timestamp)
                .ThenBy(m => m.Id)
                .Select(m => new
                {
                    id = m.Id,
                    chatId = m.ChatId,
                    senderId = m.SenderId,
                    text = m.Text,
                    image = m.Image,
                    timestamp = m.Timestamp,
                    edited = m.Edited,
                    isRead = m.IsRead,
                    isDelivered = m.IsDelivered,
                    replyToId = m.ReplyToId,
                    replyToText = m.ReplyToText,
                    replyToName = m.ReplyToName,
                    replyToIsImage = m.ReplyToIsImage
                })
                .ToListAsync();

            return Ok(messages);
        }

        // ---------- ОТМЕТИТЬ ПРОЧИТАННЫМ ----------

        [HttpPost("{chatId:int}/read")]
        public async Task<IActionResult> MarkRead(int chatId, [FromQuery] long userId)
        {
            var chat = await _db.Chats.FindAsync(chatId);
            if (chat == null) return NotFound();

            if (chat.BuyerId == userId) chat.BuyerLastRead = DateTime.UtcNow;
            else if (chat.SellerId == userId) chat.SellerLastRead = DateTime.UtcNow;
            else return BadRequest("Not a participant");

            var unread = await _db.Messages
                .Where(m => m.ChatId == chatId && m.SenderId != userId && !m.IsRead)
                .ToListAsync();

            foreach (var m in unread)
            {
                m.IsRead = true;
                m.IsDelivered = true;
            }

            try
            {
                await SaveWithRetryAsync();
            }
            catch (Exception ex)
            {
                return StatusCode(500, ex.GetBaseException().Message);
            }

            return NoContent();
        }

        // ---------- УДАЛЕНИЕ ЧАТА ----------

        [HttpDelete("{chatId:int}")]
        public async Task<IActionResult> DeleteChat(int chatId)
        {
            var chat = await _db.Chats.FindAsync(chatId);
            if (chat == null) return NotFound();

            try
            {
                var messages = _db.Messages.Where(m => m.ChatId == chatId);
                _db.Messages.RemoveRange(messages);
                _db.Chats.Remove(chat);

                await SaveWithRetryAsync();
            }
            catch (Exception ex)
            {
                return StatusCode(500, ex.GetBaseException().Message);
            }

            return NoContent();
        }

        // ---------- УДАЛЕНИЕ СООБЩЕНИЯ ----------

        [HttpDelete("{chatId:int}/messages/{messageId:int}")]
        public async Task<IActionResult> DeleteMessage(int chatId, int messageId, [FromQuery] long userId)
        {
            var msg = await _db.Messages
                .FirstOrDefaultAsync(m => m.Id == messageId && m.ChatId == chatId);

            if (msg == null) return NotFound();
            if (msg.SenderId != userId) return Forbid();

            try
            {
                _db.Messages.Remove(msg);
                await SaveWithRetryAsync();
            }
            catch (Exception ex)
            {
                return StatusCode(500, ex.GetBaseException().Message);
            }

            return NoContent();
        }

        // ---------- РЕДАКТИРОВАНИЕ СООБЩЕНИЯ ----------

        public class EditMessageDto
        {
            public long UserId { get; set; }
            public string? Text { get; set; }
        }

        [HttpPatch("{chatId:int}/messages/{messageId:int}")]
        public async Task<IActionResult> EditMessage(int chatId, int messageId, [FromBody] EditMessageDto dto)
        {
            var msg = await _db.Messages
                .FirstOrDefaultAsync(m => m.Id == messageId && m.ChatId == chatId);

            if (msg == null) return NotFound();
            if (msg.SenderId != dto.UserId) return Forbid();
            if (string.IsNullOrWhiteSpace(dto.Text)) return BadRequest("Empty text");

            msg.Text = dto.Text.Trim();
            msg.Edited = true;

            try
            {
                await SaveWithRetryAsync();
            }
            catch (Exception ex)
            {
                return StatusCode(500, ex.GetBaseException().Message);
            }

            return Ok(new
            {
                id = msg.Id,
                chatId = msg.ChatId,
                senderId = msg.SenderId,
                text = msg.Text,
                image = msg.Image,
                timestamp = msg.Timestamp,
                edited = msg.Edited,
                isRead = msg.IsRead,
                isDelivered = msg.IsDelivered,
                replyToId = msg.ReplyToId,
                replyToText = msg.ReplyToText,
                replyToName = msg.ReplyToName,
                replyToIsImage = msg.ReplyToIsImage
            });
        }

        // ---------- ПРИСУТСТВИЕ ----------

        [HttpGet("presence/{userId:long}")]
        public async Task<IActionResult> GetPresence(long userId)
        {
            var user = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId);
            if (user == null) return Ok(new { isOnline = false, lastSeen = (DateTime?)null });
            return Ok(new { isOnline = user.IsOnline, lastSeen = user.LastSeen });
        }

        // ---------- ОЧИСТКА ДУБЛЕЙ ----------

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
                var keepId = ordered[0].Id;

                foreach (var dup in ordered.Skip(1))
                {
                    var msgs = await _db.Messages.Where(m => m.ChatId == dup.Id).ToListAsync();
                    foreach (var m in msgs) m.ChatId = keepId;

                    _db.Chats.Remove(dup);
                    removed++;
                }
            }

            try
            {
                await SaveWithRetryAsync();
            }
            catch (Exception ex)
            {
                return StatusCode(500, ex.GetBaseException().Message);
            }

            return Ok(new { removed });
        }
    }
}