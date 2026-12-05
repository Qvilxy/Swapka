using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Swapka.Api.Data;
using Swapka.Api.Models;

namespace Swapka.Api.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class AdsController : ControllerBase
    {
        private readonly AppDbContext _context;

        public AdsController(AppDbContext context)
        {
            _context = context;
        }

        // GET: api/ads
        [HttpGet]
        public async Task<ActionResult<IEnumerable<AdDto>>> GetAds()
        {
            var ads = await _context.Ads
                .OrderByDescending(a => a.CreatedAt)
                .Select(a => new AdDto
                {
                    Id = a.Id,
                    Title = a.Title,
                    Price = a.Price,
                    City = a.City,
                    Category = a.Category,
                    Description = a.Description,
                    Photos = a.Photos,
                    UserId = a.UserId,
                    UserName = a.UserName,
                    UserUsername = a.UserUsername,
                    UserPhoto = a.UserPhoto,
                    CreatedAt = a.CreatedAt
                })
                .ToListAsync();

            return Ok(ads);
        }

        // GET: api/ads/5
        [HttpGet("{id}")]
        public async Task<ActionResult<AdDto>> GetAd(int id)
        {
            var ad = await _context.Ads.FindAsync(id);
            if (ad == null) return NotFound();

            var dto = new AdDto
            {
                Id = ad.Id,
                Title = ad.Title,
                Price = ad.Price,
                City = ad.City,
                Category = ad.Category,
                Description = ad.Description,
                Photos = ad.Photos,
                UserId = ad.UserId,
                UserName = ad.UserName,
                UserUsername = ad.UserUsername,
                UserPhoto = ad.UserPhoto,
                CreatedAt = ad.CreatedAt
            };

            return Ok(dto);
        }

        // POST: api/ads
        [HttpPost]
        public async Task<ActionResult<AdDto>> CreateAd(CreateAdDto createAdDto)
        {
            var ad = new Ad
            {
                Title = createAdDto.Title,
                Price = createAdDto.Price,
                City = createAdDto.City,
                Category = createAdDto.Category,
                Description = createAdDto.Description,
                Photos = createAdDto.Photos,
                UserId = createAdDto.UserId,
                UserName = createAdDto.UserName,
                UserUsername = createAdDto.UserUsername,
                UserPhoto = createAdDto.UserPhoto,
                CreatedAt = DateTime.UtcNow
            };

            _context.Ads.Add(ad);
            await _context.SaveChangesAsync();

            var resultDto = new AdDto
            {
                Id = ad.Id,
                Title = ad.Title,
                Price = ad.Price,
                City = ad.City,
                Category = ad.Category,
                Description = ad.Description,
                Photos = ad.Photos,
                UserId = ad.UserId,
                UserName = ad.UserName,
                UserUsername = ad.UserUsername,
                UserPhoto = ad.UserPhoto,
                CreatedAt = ad.CreatedAt
            };

            return CreatedAtAction(nameof(GetAd), new { id = ad.Id }, resultDto);
        }

        // PUT: api/ads/5
        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateAd(int id, UpdateAdDto updateAdDto)
        {
            var ad = await _context.Ads.FindAsync(id);
            if (ad == null) return NotFound();

            ad.Title = updateAdDto.Title;
            ad.Price = updateAdDto.Price;
            ad.City = updateAdDto.City;
            ad.Category = updateAdDto.Category;
            ad.Description = updateAdDto.Description;
            ad.Photos = updateAdDto.Photos;

            await _context.SaveChangesAsync();
            return NoContent();
        }

        // DELETE: api/ads/5
        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteAd(int id)
        {
            var ad = await _context.Ads.FindAsync(id);
            if (ad == null) return NotFound();

            _context.Ads.Remove(ad);
            await _context.SaveChangesAsync();
            return NoContent();
        }
    }

    // ============================================================
    // DTOs
    // ============================================================

    public class AdDto
    {
        public int Id { get; set; }
        public string Title { get; set; } = string.Empty;
        public string Price { get; set; } = string.Empty;
        public string City { get; set; } = string.Empty;
        public string? Category { get; set; }
        public string? Description { get; set; }
        public string? Photos { get; set; }
        public long UserId { get; set; }
        public string? UserName { get; set; }
        public string? UserUsername { get; set; }
        public string? UserPhoto { get; set; }
        public DateTime CreatedAt { get; set; }
    }

    public class CreateAdDto
    {
        public string Title { get; set; } = string.Empty;
        public string Price { get; set; } = string.Empty;
        public string City { get; set; } = string.Empty;
        public string? Category { get; set; }
        public string? Description { get; set; }
        public string? Photos { get; set; }
        public long UserId { get; set; }
        public string? UserName { get; set; }
        public string? UserUsername { get; set; }
        public string? UserPhoto { get; set; }
    }

    public class UpdateAdDto
    {
        public string Title { get; set; } = string.Empty;
        public string Price { get; set; } = string.Empty;
        public string City { get; set; } = string.Empty;
        public string? Category { get; set; }
        public string? Description { get; set; }
        public string? Photos { get; set; }
    }
}