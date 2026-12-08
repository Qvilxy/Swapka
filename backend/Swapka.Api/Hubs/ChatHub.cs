using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Swapka.Api.Data;
using Swapka.Api.Models;
using System.Collections.Concurrent;
using System.Text;
using System.Text.Json;

namespace Swapka.Api.Hubs
{
    public class ChatHub : Hub
    {
        private readonly AppDbContext _db;
        private static readonly ConcurrentDictionary<long, int> _online = new();
        private static readonly ConcurrentDictionary<string, SemaphoreSlim> _locks = new();
        private static readonly SemaphoreSlim _dbWriteLock = new(1, 1);
        private static readonly HttpClient _botHttp = new() { Timeout = TimeSpan.FromSeconds(5) };
        private const string BotHookUrl = "http://127.0.0.1:8099/notify";

        public ChatHub(AppDbContext db)
        {
            _db = db;
        }

        // ---------- ХЕЛПЕР: сохранение с retry ----------

        private async Task SaveWithRetryAsync(int attempts = 4)
        {
            await _dbWriteLock.WaitAsync();
            try
            {
                for (int i = 0; i < attempts; i++)
                {
                    try
                    {
                        await _db.SaveChangesAsync();
                        return;
                    }
                    catch (DbUpdateException) when (i < attempts - 1)
                    {
                        await Task.Delay(120 * (i + 1));
                    }
                    catch (Microsoft.Data.Sqlite.SqliteException ex) when (ex.SqliteErrorCode == 5 && i < attempts - 1)
                    {
                        await Task.Delay(120 * (i + 1));
                    }
                }
                await _db.SaveChangesAsync();
            }
            finally
            {
                _dbWriteLock.Release();
            }
        }

        // ---------- ХЕЛПЕР: уведомление Python-бота ----------

        private static void NotifyBot(int chatId, long senderId, string? text, bool hasImage)
        {
            _ = Task.Run(async () =>
            {
                try
                {
                    var payload = new
                    {
                        chatId = chatId,
                        senderId = senderId,
                        text = text ?? string.Empty,
                        hasImage = hasImage
                    };
                    var json = JsonSerializer.Serialize(payload);
                    using var content = new StringContent(json, Encoding.UTF8, "application/json");
                    await _botHttp.PostAsync(BotHookUrl, content);
                }
                catch { }
            });
        }

        // ---------- ПРИСУТСТВИЕ ----------

        public async Task JoinUserGroup(long userId, string? name, string? username, string? photo)
        {
            await Groups.AddToGroupAsync(Context.ConnectionId, $"user_{userId}");
            Context.Items["userId"] = userId;

            var user = await _db.Users.FindAsync(userId);
            if (user == null)
            {
                user = new User { Id = userId };
                _db.Users.Add(user);
            }

            bool incomingIsReal = !string.IsNullOrWhiteSpace(name)
                                  && !name.StartsWith("Гость")
                                  && !name.StartsWith("User ");

            if (incomingIsReal)
                user.Name = name;
            else if (string.IsNullOrWhiteSpace(user.Name))
                user.Name = name ?? $"Пользователь {userId}";

            if (!string.IsNullOrWhiteSpace(username)) user.Username = username;

            bool hasAnyPhoto = !string.IsNullOrWhiteSpace(user.PhotoData)
                            || !string.IsNullOrWhiteSpace(user.Photo);

            if (!hasAnyPhoto && !string.IsNullOrWhiteSpace(photo))
            {
                user.Photo = photo;

                if (photo.StartsWith("http"))
                {
                    try
                    {
                        using var http = new HttpClient { Timeout = TimeSpan.FromSeconds(8) };
                        var bytes = await http.GetByteArrayAsync(photo);
                        if (bytes.Length > 0 && bytes.Length < 5_000_000)
                        {
                            user.PhotoData = "data:image/jpeg;base64," + Convert.ToBase64String(bytes);
                            user.Photo = null;
                        }
                    }
                    catch { }
                }
            }

            user.IsOnline = true;
            user.LastSeen = DateTime.UtcNow;

            try { await SaveWithRetryAsync(); }
            catch (Exception ex) { Console.WriteLine($"[JoinUserGroup] save failed: {ex.GetBaseException().Message}"); }

            _online.AddOrUpdate(userId, 1, (_, c) => c + 1);
            await Clients.Others.SendAsync("PresenceChanged", userId, true, user.LastSeen);
        }

        public override async Task OnDisconnectedAsync(Exception? exception)
        {
            if (Context.Items.TryGetValue("userId", out var v) && v is long id)
            {
                var left = _online.AddOrUpdate(id, 0, (_, c) => Math.Max(0, c - 1));

                if (left == 0)
                {
                    _online.TryRemove(id, out _);

                    try
                    {
                        var user = await _db.Users.FindAsync(id);
                        if (user != null)
                        {
                            user.IsOnline = false;
                            user.LastSeen = DateTime.UtcNow;
                            await SaveWithRetryAsync();
                        }
                    }
                    catch (Exception ex) { Console.WriteLine($"[OnDisconnected] save failed: {ex.GetBaseException().Message}"); }

                    await Clients.Others.SendAsync("PresenceChanged", id, false, DateTime.UtcNow);
                }
            }

            await base.OnDisconnectedAsync(exception);
        }

        public async Task Heartbeat(long userId)
        {
            try
            {
                var user = await _db.Users.FindAsync(userId);
                if (user == null) return;
                user.LastSeen = DateTime.UtcNow;
                user.IsOnline = true;
                await SaveWithRetryAsync();
            }
            catch (Exception ex) { Console.WriteLine($"[Heartbeat] save failed: {ex.GetBaseException().Message}"); }
        }

        // ---------- ЧАТЫ ----------

        public async Task JoinChatRoom(int chatId)
        {
            await Groups.AddToGroupAsync(Context.ConnectionId, $"chat_{chatId}");
        }

        public async Task GetOrCreateChat(int adId, long userA, long userB)
        {
            if (userA == userB) throw new HubException("Нельзя создать чат с самим собой");

            long lo = Math.Min(userA, userB);
            long hi = Math.Max(userA, userB);

            string key = $"{adId}:{lo}:{hi}";
            var gate = _locks.GetOrAdd(key, _ => new SemaphoreSlim(1, 1));

            await gate.WaitAsync();
            try
            {
                var existing = await _db.Chats.FirstOrDefaultAsync(c =>
                    c.AdId == adId && c.BuyerId == lo && c.SellerId == hi);

                if (existing != null)
                {
                    await Clients.Caller.SendAsync("ChatReady", existing);
                    return;
                }

                var chat = new Chat
                {
                    AdId = adId,
                    BuyerId = lo,
                    SellerId = hi,
                    CreatedAt = DateTime.UtcNow,
                    UpdatedAt = DateTime.UtcNow
                };

                _db.Chats.Add(chat);
                await SaveWithRetryAsync();

                await Clients.Caller.SendAsync("ChatReady", chat);
            }
            finally { gate.Release(); }
        }

        public async Task SendMessage(int chatId, long senderId, string? text, string? image, int? replyToId)
        {
            var chat = await _db.Chats.AsNoTracking().FirstOrDefaultAsync(c => c.Id == chatId);

            if (chat == null)
            {
                await Clients.Caller.SendAsync("Error", $"Чат {chatId} не найден");
                return;
            }

            if (chat.BuyerId != senderId && chat.SellerId != senderId)
            {
                await Clients.Caller.SendAsync("Error", "Вы не участник этого чата");
                return;
            }

            // Данные сообщения, на которое отвечаем
            string? replyText = null;
            string? replyName = null;
            bool replyIsImage = false;

            if (replyToId.HasValue)
            {
                var orig = await _db.Messages.AsNoTracking()
                    .FirstOrDefaultAsync(m => m.Id == replyToId.Value && m.ChatId == chatId);
                if (orig != null)
                {
                    replyIsImage = !string.IsNullOrEmpty(orig.Image);
                    replyText = replyIsImage ? "📷 Фотография" : (orig.Text ?? "");
                    if (replyText.Length > 80) replyText = replyText.Substring(0, 80) + "…";

                    var replyUser = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == orig.SenderId);
                    replyName = replyUser?.Name ?? $"Пользователь {orig.SenderId}";
                }
            }

            var message = new Message
            {
                ChatId = chatId,
                SenderId = senderId,
                Text = text ?? string.Empty,
                Image = image,
                Timestamp = DateTime.UtcNow,
                IsRead = false,
                IsDelivered = false,
                ReplyToId = replyToId,
                ReplyToText = replyText,
                ReplyToName = replyName,
                ReplyToIsImage = replyIsImage
            };

            await _dbWriteLock.WaitAsync();
            try
            {
                bool saved = false;

                for (int attempt = 0; attempt < 4 && !saved; attempt++)
                {
                    try
                    {
                        _db.ChangeTracker.Clear();

                        var trackedChat = await _db.Chats.FindAsync(chatId);
                        if (trackedChat == null) break;

                        trackedChat.UpdatedAt = DateTime.UtcNow;
                        _db.Messages.Add(message);

                        var sender = await _db.Users.FindAsync(senderId);
                        if (sender != null)
                        {
                            sender.LastSeen = DateTime.UtcNow;
                            sender.IsOnline = true;
                        }

                        await _db.SaveChangesAsync();
                        saved = true;
                    }
                    catch (Exception ex) when (attempt < 3)
                    {
                        Console.WriteLine($"[SendMessage] attempt {attempt + 1} failed: {ex.GetBaseException().Message}");
                        _db.ChangeTracker.Clear();
                        await Task.Delay(150 * (attempt + 1));
                    }
                }

                if (!saved)
                {
                    await Clients.Caller.SendAsync("Error", "Не удалось сохранить сообщение");
                    return;
                }
            }
            finally { _dbWriteLock.Release(); }

            // Проверяем онлайн ли получатель — если да, помечаем как доставленное
            long recipientId = chat.BuyerId == senderId ? chat.SellerId : chat.BuyerId;
            bool recipientOnline = _online.ContainsKey(recipientId);

            if (recipientOnline)
            {
                try
                {
                    await _dbWriteLock.WaitAsync();
                    try
                    {
                        var tracked = await _db.Messages.FindAsync(message.Id);
                        if (tracked != null)
                        {
                            tracked.IsDelivered = true;
                            await _db.SaveChangesAsync();
                        }
                    }
                    finally { _dbWriteLock.Release(); }
                }
                catch { }
            }

            var payload = new
            {
                id = message.Id,
                chatId = message.ChatId,
                senderId = message.SenderId,
                text = message.Text,
                image = message.Image,
                timestamp = message.Timestamp,
                edited = false,
                isDelivered = recipientOnline,
                isRead = false,
                replyToId = message.ReplyToId,
                replyToText = message.ReplyToText,
                replyToName = message.ReplyToName,
                replyToIsImage = message.ReplyToIsImage
            };

            await Clients.Group($"chat_{chatId}").SendAsync("ReceiveMessage", payload);
            await Clients.Group($"user_{chat.BuyerId}").SendAsync("ChatUpdated");
            await Clients.Group($"user_{chat.SellerId}").SendAsync("ChatUpdated");

            NotifyBot(chatId, senderId, message.Text, !string.IsNullOrEmpty(message.Image));
        }

        // ---------- ОТМЕТКА ПРОЧИТАННЫМ ----------

        public async Task MarkMessagesRead(int chatId, long userId)
        {
            var chat = await _db.Chats.AsNoTracking().FirstOrDefaultAsync(c => c.Id == chatId);
            if (chat == null) return;

            List<int> readIds;

            await _dbWriteLock.WaitAsync();
            try
            {
                var trackedChat = await _db.Chats.FindAsync(chatId);
                if (trackedChat != null)
                {
                    if (trackedChat.BuyerId == userId)
                        trackedChat.BuyerLastRead = DateTime.UtcNow;
                    else if (trackedChat.SellerId == userId)
                        trackedChat.SellerLastRead = DateTime.UtcNow;
                }

                var unread = await _db.Messages
                    .Where(m => m.ChatId == chatId && m.SenderId != userId && !m.IsRead)
                    .ToListAsync();

                foreach (var m in unread)
                {
                    m.IsRead = true;
                    m.IsDelivered = true;
                }

                readIds = unread.Select(m => m.Id).ToList();

                if (unread.Count > 0 || trackedChat != null)
                    await _db.SaveChangesAsync();
            }
            finally { _dbWriteLock.Release(); }

            if (readIds.Count > 0)
            {
                await Clients.Group($"chat_{chatId}").SendAsync("MessagesRead", new
                {
                    readerId = userId,
                    messageIds = readIds
                });
            }

            await Clients.Group($"user_{chat.BuyerId}").SendAsync("ChatUpdated");
            await Clients.Group($"user_{chat.SellerId}").SendAsync("ChatUpdated");
        }
    }
}