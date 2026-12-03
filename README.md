# Swapka — Telegram Mini App (In Development) 🚧

**Swapka** is a full-stack marketplace application being built as a Telegram Mini App. The project is currently in active development and is not yet ready for production use. It aims to provide a seamless buying & selling experience directly within Telegram with a modern UI and robust backend.

## ⚠️ Project Status

> **This project is under active development.** Features may be incomplete, APIs may change without notice, and the application is not intended for public or commercial use at this stage.

## ✨ Current Features

-   **Telegram Native Integration:** Basic Web Apps API support (theme adaptation, back button handling).
-   **Full-Stack Architecture:** ASP.NET Core 10 API + SQLite database + Vanilla JS frontend.
-   **Interactive Navigation:** Custom bottom tab bar with physics-based indicator animations.
-   **User Profiles:** Avatar display, rating system, and personal ad history.
-   **Responsive Design:** Mobile-first layout with dark/light theme support.
-   **Local Testing:** Configured for secure local development via Cloudflare Tunnel.

## 🛠 Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | HTML5, CSS3 (Custom Properties), Vanilla JavaScript (ES6+) |
| **Backend** | ASP.NET Core 10, Entity Framework Core |
| **Database** | SQLite (Development), PostgreSQL (Planned for Production) |
| **DevOps** | Docker, Cloudflare Tunnel, GitHub Actions |
| **Tools** | Git, Visual Studio / VS Code |

## 🚀 Local Development Setup

### Prerequisites

-   [.NET SDK 10.0](https://dotnet.microsoft.com/download/dotnet/10.0) or later
-   [Git](https://git-scm.com/downloads)
-   [Cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/) (for local TG testing)

### Running Locally

1.  **Clone the repository:**
    ```bash
    git clone https://github.com/Qvilxy/Swapka.git
    cd Swapka
    ```

2.  **Restore dependencies and run the API:**
    ```bash
    cd backend/Swapka.Api
    dotnet restore
    dotnet run
    ```
    The server will start at `http://localhost:5172`.

3.  **Expose locally via Cloudflare Tunnel (For TG Bot Testing):**
    Open a new terminal window:
    ```bash
    cloudflared tunnel --url http://localhost:5172
    ```
    Copy the generated `trycloudflare.com` URL and paste it into your BotFather Menu Button settings.

### Docker Support

A multi-stage `Dockerfile` is included for consistent local environments:

```bash
docker build -t swapka-api .
docker run -p 8080:8080 -e FRONTEND_PATH=/app/frontend swapka-api
