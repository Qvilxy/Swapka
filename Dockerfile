FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY . .
WORKDIR /src/backend/Swapka.Api
RUN dotnet restore
RUN dotnet publish -c Release -o /app/publish

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish .

# Фронтенд кладём в отдельную папку внутри контейнера
COPY --from=build /src/index.html /app/frontend/
COPY --from=build /src/css /app/frontend/css
COPY --from=build /src/js /app/frontend/js
COPY --from=build /src/components /app/frontend/components
COPY --from=build /src/assets /app/frontend/assets

ENV ASPNETCORE_URLS=http://+:8080
ENV FRONTEND_PATH=/app/frontend
EXPOSE 8080

ENTRYPOINT ["dotnet", "Swapka.Api.dll"]