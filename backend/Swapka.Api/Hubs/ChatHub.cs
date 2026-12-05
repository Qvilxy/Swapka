using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Swapka.Api.Data;
using Swapka.Api.Models;
using System.Collections.Concurrent;

namespace Swapka.Api.Hubs
{
    public class ChatHub : Hub
    {
        private readonly AppDbContext _db;
        private static readonly ConcurrentDictionary<long, int> _online = new();

        // блокировка на пару (adId + участники), чтобы двойной тап не создал два чата
        private static readonly ConcurrentDictionary<string, SemaphoreSlim> _locks = new();

        public ChatHub(AppDbContext db)
        {
            _db = db;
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
            if (!string.IsNullOrWhiteSpace(photo)) user.Photo = photo;

            user.IsOnline = true;
            user.LastSeen = DateTime.UtcNow;
            await _db.SaveChangesAsync();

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

                    var user = await _db.Users.FindAsync(id);
                    if (user != null)
                    {
                        user.IsOnline = false;
                        user.LastSeen = DateTime.UtcNow;
                        await _db.SaveChangesAsync();
                    }

                    await Clients.Others.SendAsync("PresenceChanged", id, false, DateTime.UtcNow);
                }
            }

            await base.OnDisconnectedAsync(exception);
        }

        public async Task Heartbeat(long userId)
        {
            var user = await _db.Users.FindAsync(userId);
            if (user == null) return;
            user.LastSeen = DateTime.UtcNow;
            user.IsOnline = true;
            await _db.SaveChangesAsync();
        }

        // ---------- ЧАТЫ ----------

        public async Task JoinChatRoom(int chatId)
        {
            await Groups.AddToGroupAsync(Context.ConnectionId, $"chat_{chatId}");
        }

        public async Task GetOrCreateChat(int adId, long userA, long userB)
        {
            if (userA == userB)
                throw new HubException("Нельзя создать чат с самим собой");

            // нормализация: меньший ID всегда первый — порядок нажатия не важен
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
                await _db.SaveChangesAsync();

                await Clients.Caller.SendAsync("ChatReady", chat);
            }
            finally
            {
                gate.Release();
            }
        }

        public async Task SendMessage(int chatId, long senderId, string? text, string? image)
        {
            var chat = await _db.Chats.FindAsync(chatId);
            if (chat == null) throw new HubException($"Чат {chatId} не найден");

            if (chat.BuyerId != senderId && chat.SellerId != senderId)
                throw new HubException("Вы не участник этого чата");

            var message = new Message
            {
                ChatId = chatId,
                SenderId = senderId,
                Text = text ?? string.Empty,
                Image = image,
                Timestamp = DateTime.UtcNow,
                IsRead = false
            };

            try
            {
                _db.Messages.Add(message);
                chat.UpdatedAt = DateTime.UtcNow;

                var sender = await _db.Users.FindAsync(senderId);
                if (sender != null)
                {
                    sender.LastSeen = DateTime.UtcNow;
                    sender.IsOnline = true;
                }

                await _db.SaveChangesAsync();
            }
            catch (Exception ex)
            {
                throw new HubException("Ошибка сохранения: " + ex.GetBaseException().Message);
            }

            await Clients.Group($"chat_{chatId}").SendAsync("ReceiveMessage", message);
            await Clients.Group($"user_{chat.BuyerId}").SendAsync("ChatUpdated");
            await Clients.Group($"user_{chat.SellerId}").SendAsync("ChatUpdated");
        }
    }
}