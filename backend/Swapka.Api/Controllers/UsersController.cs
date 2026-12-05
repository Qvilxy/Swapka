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
        private static readonly HttpClient _http = new() { Timeout = TimeSpan.FromSeconds(10) };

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

        [HttpPost]
        public async Task<IActionResult> Upsert([FromBody] UpsertUserDto dto)
        {
            if (dto.Id <= 0) return BadRequest("Invalid id");

            var user = await _db.Users.FindAsync(dto.Id);
            if (user == null)
            {
                user = new User { Id = dto.Id };
                _db.Users.Add(user);
            }

            bool incomingIsReal = !string.IsNullOrWhiteSpace(dto.Name)
                                  && !dto.Name.StartsWith("Гость")
                                  && !dto.Name.StartsWith("User ");

            if (incomingIsReal) user.Name = dto.Name;
            else if (string.IsNullOrWhiteSpace(user.Name))
                user.Name = dto.Name ?? $"Пользователь {dto.Id}";

            if (!string.IsNullOrWhiteSpace(dto.Username)) user.Username = dto.Username;

            if (!string.IsNullOrWhiteSpace(dto.PhotoData))
            {
                user.PhotoData = dto.PhotoData;
            }
            else if (!string.IsNullOrWhiteSpace(dto.Photo) && string.IsNullOrWhiteSpace(user.PhotoData))
            {
                try
                {
                    var bytes = await _http.GetByteArrayAsync(dto.Photo);
                    var base64 = "data:image/jpeg;base64," + Convert.ToBase64String(bytes);
                    user.PhotoData = base64;
                }
                catch
                {
                    user.Photo = dto.Photo;
                }
            }

            user.LastSeen = DateTime.UtcNow;
            await _db.SaveChangesAsync();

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
            var user = await _db.Users.FindAsync(id);
            if (user == null) return NotFound();

            return Ok(new
            {
                id = user.Id,
                name = user.Name,
                username = user.Username,
                photo = user.PhotoData ?? user.Photo,
                lastSeen = user.LastSeen,
                isOnline = user.IsOnline
            });
        }

        [HttpGet("avatar")]
        public async Task<IActionResult> ProxyAvatar([FromQuery] string url)
        {
            if (string.IsNullOrWhiteSpace(url)) return BadRequest();

            if (!url.Contains("telesco.pe") && !url.Contains("telegram.org") && !url.Contains("t.me"))
                return BadRequest("Invalid domain");

            try
            {
                var bytes = await _http.GetByteArrayAsync(url);
                return File(bytes, "image/jpeg");
            }
            catch
            {
                return NotFound();
            }
        }
    }
}