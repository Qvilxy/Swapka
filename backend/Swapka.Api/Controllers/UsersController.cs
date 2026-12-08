using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Swapka.Api.Data;
using Swapka.Api.Models;

namespace Swapka.Api.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class UsersController : ControllerBase
    {
        private readonly AppDbContext _db;
        private static readonly HttpClient _http = new() { Timeout = TimeSpan.FromSeconds(8) };
        private static readonly SemaphoreSlim _writeLock = new(1, 1);

        public UsersController(AppDbContext db)
        {
            _db = db;
        }

        public class UpsertUserDto
        {
            public long Id { get; set; }
            public string? Name { get; set; }
            public string? Username { get; set; }
            public string? Photo { get; set; }
            public string? PhotoData { get; set; }
        }

        public class LinkDirectDto
        {
            public long UserId { get; set; }
            public string? InitData { get; set; }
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

        [HttpPost]
        public async Task<IActionResult> Upsert([FromBody] UpsertUserDto dto)
        {
            if (dto.Id <= 0) return BadRequest("Invalid id");

            var user = await _db.Users.FindAsync(dto.Id);
            bool isNew = user == null;

            if (isNew)
            {
                user = new User { Id = dto.Id };
                _db.Users.Add(user);
            }

            // Имя
            bool incomingIsReal = !string.IsNullOrWhiteSpace(dto.Name)
                                  && !dto.Name.StartsWith("Гость")
                                  && !dto.Name.StartsWith("User ");

            if (incomingIsReal) user!.Name = dto.Name;
            else if (string.IsNullOrWhiteSpace(user!.Name))
                user.Name = dto.Name ?? $"Пользователь {dto.Id}";

            if (!string.IsNullOrWhiteSpace(dto.Username)) user.Username = dto.Username;

            // === АВАТАР ===
            if (!string.IsNullOrWhiteSpace(dto.PhotoData))
            {
                user.PhotoData = dto.PhotoData;
                user.Photo = null;
            }
            else if (!string.IsNullOrWhiteSpace(dto.Photo) && string.IsNullOrWhiteSpace(user.PhotoData))
            {
                user.Photo = dto.Photo;

                try
                {
                    var bytes = await _http.GetByteArrayAsync(dto.Photo);
                    if (bytes.Length > 0 && bytes.Length < 5_000_000)
                    {
                        user.PhotoData = "data:image/jpeg;base64," + Convert.ToBase64String(bytes);
                        user.Photo = null;
                    }
                }
                catch
                {
                    // не скачалось — оставляем URL
                }
            }

            user.LastSeen = DateTime.UtcNow;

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
                id = user.Id,
                name = user.Name,
                username = user.Username,
                photo = user.PhotoData ?? user.Photo
            });
        }

        [HttpGet("{id:long}")]
        public async Task<IActionResult> Get(long id)
        {
            var user = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == id);
            if (user == null) return NotFound();

            return Ok(new
            {
                id = user.Id,
                name = user.Name,
                username = user.Username,
                photo = user.PhotoData ?? user.Photo,
                lastSeen = user.LastSeen,
                isOnline = user.IsOnline,
                telegramChatId = user.TelegramChatId
            });
        }

        // Привязка Telegram к аккаунту Swapka (ручная, через query)
        [HttpPost("link-telegram")]
        public async Task<IActionResult> LinkTelegram([FromQuery] long userId, [FromQuery] long telegramChatId)
        {
            var user = await _db.Users.FindAsync(userId);
            if (user == null) return NotFound();

            user.TelegramChatId = telegramChatId;

            try
            {
                await SaveWithRetryAsync();
            }
            catch (Exception ex)
            {
                return StatusCode(500, ex.GetBaseException().Message);
            }

            return Ok();
        }

        // Автопривязка из Mini App — БЕЗ sendData (не закрывает приложение)
        [HttpPost("link-telegram-direct")]
        public async Task<IActionResult> LinkDirect([FromBody] LinkDirectDto dto)
        {
            if (dto.UserId <= 0) return BadRequest();

            var user = await _db.Users.FindAsync(dto.UserId);
            if (user == null)
            {
                user = new User { Id = dto.UserId, Name = $"Пользователь {dto.UserId}" };
                _db.Users.Add(user);
            }

            // В личном чате с ботом chat_id == user_id
            user.TelegramChatId = dto.UserId;

            try
            {
                await SaveWithRetryAsync();
            }
            catch (Exception ex)
            {
                return StatusCode(500, ex.GetBaseException().Message);
            }

            return Ok(new { linked = true });
        }

        // Прокси аватарок
        [HttpGet("avatar")]
        public async Task<IActionResult> ProxyAvatar([FromQuery] string url)
        {
            if (string.IsNullOrWhiteSpace(url)) return BadRequest();

            bool allowed = url.Contains("telesco.pe")
                        || url.Contains("telegram.org")
                        || url.Contains("t.me");

            if (!allowed) return BadRequest("Invalid domain");

            try
            {
                var bytes = await _http.GetByteArrayAsync(url);
                Response.Headers["Cache-Control"] = "public, max-age=86400";
                return File(bytes, "image/jpeg");
            }
            catch
            {
                return NotFound();
            }
        }
    }
}