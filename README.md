# laravel-ftp-deploy

[![npm version](https://img.shields.io/npm/v/laravel-ftp-deploy.svg)](https://www.npmjs.com/package/laravel-ftp-deploy)
[![npm downloads](https://img.shields.io/npm/dm/laravel-ftp-deploy.svg)](https://www.npmjs.com/package/laravel-ftp-deploy)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](https://opensource.org/licenses/MIT)

[English](#english) | [Deutsch](#deutsch) | [فارسی](#persian-فارسی)

---

## English

Smart CLI tool to deploy Laravel applications to shared hosting via FTP/FTPS with automatic Git-based versioning.

### Features
- 🏷️ **Automatic Versioning**: Calculates app version from Git commit count (`git rev-list --count HEAD`) and updates `config/app_version.php` before upload.
- 🔄 **Smart Upload**: Tracks state (via `.last_deployed`) and only uploads modified or untracked Git files.
- 🗂️ **Dual-Path Routing**: Maps local `public/` directory and Laravel root to separate remote folders (e.g., standard shared hosting structures).
- ⚡ **Automated Builds**: Runs `npm run build` locally before uploading.
- 🔒 **Security-First**: Ignores `.env`, `.env.*`, and `deploy.config.json` automatically.
- 🛡️ **Concurrency Lock**: Prevents running multiple deployments simultaneously.
- 👀 **Dry Run**: Preview the upload schedule and file route list without connecting.

### Installation

Make sure you have [Node.js](https://nodejs.org/) installed (version 18 or higher).

Install the tool globally so you can use it in all your projects:

```bash
npm install -g laravel-ftp-deploy
```

After installation, the `laravel-ftp-deploy` command is available globally in your terminal.

**No login required** — the FTP credentials you provide in `deploy.config.json` are used securely per-project.

### Usage Guide

Navigate to your Laravel project root directory:

1. Initialize the deployment files:
   ```bash
   laravel-ftp-deploy init
   ```
   This will create a `deploy.config.json` configuration file, setup `config/app_version.php`, and append files to `.gitignore`.

2. Open `deploy.config.json` and configure your FTP credentials and remote directories:
   ```json
   {
     "ftp": { "host": "ftp.example.com", "port": 21, "user": "username", "password": "password", "secure": true },
     "remote": { "root": "/path/to/laravel-root", "public": "/path/to/public_html" },
     "build": { "command": "npm run build", "skip": false },
     "exclude": ["node_modules/**", "vendor/**", "storage/logs/**"],
     "versionFile": { "path": "config/app_version.php", "format": "1.0.{commitCount}" }
   }
   ```
   *Note: `remote.root` is where main Laravel directories reside. `remote.public` is where your frontend assets (the `public/` directory contents) go.*

3. Deploy your application:
   ```bash
   laravel-ftp-deploy deploy
   ```

### Commands Reference
```bash
laravel-ftp-deploy status                    # Show changes since last deploy without uploading
laravel-ftp-deploy deploy                    # Build + upload modified files
laravel-ftp-deploy deploy --dry-run          # Preview target routing and files only
laravel-ftp-deploy deploy --force-upload     # Force upload all project files
laravel-ftp-deploy deploy --skip-build       # Skip running the build command
laravel-ftp-deploy deploy --prune            # Remove deleted local files from remote
laravel-ftp-deploy deploy --yes              # Auto-approve prompts
```

---

## Deutsch

Intelligentes CLI-Tool für die Bereitstellung (Deployment) von Laravel-Anwendungen auf Shared Hosting via FTP/FTPS mit automatischer Versionsverwaltung auf Git-Basis.

### Features
- 🏷️ **Automatische Versionierung**: Berechnet die Version aus der Anzahl der Git-Commits (`git rev-list --count HEAD`) und schreibt sie vor dem Upload in `config/app_version.php`.
- 🔄 **Intelligenter Upload**: Speichert den Status (in `.last_deployed`) und lädt nur geänderte oder neue Git-Dateien hoch.
- 🗂️ **Duale Pfadverteilung**: Verteilt das lokale `public/`-Verzeichnis und den Laravel-Kern auf unterschiedliche Remote-Ordner (ideal für Shared Hosting).
- ⚡ **Automatische Builds**: Führt vor dem Upload lokal `npm run build` aus.
- 🔒 **Sicherheit**: Schließt `.env`, `.env.*` und `deploy.config.json` automatisch vom Upload aus.
- 🛡️ **Sperrsystem**: Verhindert, dass mehrere Bereitstellungen gleichzeitig laufen.
- 👀 **Trockenlauf (Dry Run)**: Zeigt den Ablaufplan und die Zieldateien an, ohne sich mit dem Server zu verbinden.

### Installation

Stellen Sie sicher, dass [Node.js](https://nodejs.org/) (Version 18 oder höher) installiert ist.

Installieren Sie das Tool global, damit Sie es in allen Ihren Projekten verwenden können:

```bash
npm install -g laravel-ftp-deploy
```

Nach der Installation ist der Befehl `laravel-ftp-deploy` überall in Ihrem Terminal verfügbar.

**Keine Anmeldung erforderlich** — Die FTP-Zugangsdaten, die Sie in `deploy.config.json` angeben, werden sicher pro Projekt verwendet.

### Bedienungsanleitung

Wechseln Sie in das Hauptverzeichnis Ihres Laravel-Projekts:

1. Initialisieren Sie die Bereitstellungsdateien:
   ```bash
   laravel-ftp-deploy init
   ```
   Dadurch werden die Konfigurationsdatei `deploy.config.json` und `config/app_version.php` erstellt sowie die `.gitignore` aktualisiert.

2. Öffnen Sie `deploy.config.json` und tragen Sie Ihre FTP-Zugangsdaten und Serverpfade ein:
   ```json
   {
     "ftp": { "host": "ftp.example.com", "port": 21, "user": "username", "password": "password", "secure": true },
     "remote": { "root": "/pfad/zu/laravel-root", "public": "/pfad/zu/public_html" },
     "build": { "command": "npm run build", "skip": false },
     "exclude": ["node_modules/**", "vendor/**", "storage/logs/**"],
     "versionFile": { "path": "config/app_version.php", "format": "1.0.{commitCount}" }
   }
   ```
   *Hinweis: `remote.root` ist der Pfad für den Laravel-Kern. `remote.public` ist das Verzeichnis, in dem die öffentlichen Assets (normalerweise `public_html` oder `www`) liegen.*

3. Starten Sie das Deployment:
   ```bash
   laravel-ftp-deploy deploy
   ```

### Befehlsübersicht
```bash
laravel-ftp-deploy status                    # Zeigt Änderungen seit dem letzten Deployment ohne Upload
laravel-ftp-deploy deploy                    # Build ausführen + geänderte Dateien hochladen
laravel-ftp-deploy deploy --dry-run          # Nur Vorschau der Pfade und Dateien anzeigen
laravel-ftp-deploy deploy --force-upload     # Alle Projektdateien erneut hochladen
laravel-ftp-deploy deploy --skip-build       # Build-Befehl überspringen
laravel-ftp-deploy deploy --prune            # Gelöschte lokale Dateien auf dem Server entfernen
laravel-ftp-deploy deploy --yes              # Abfragen automatisch mit "Ja" beantworten
```

---

## Persian (فارسی)

ابزار خط فرمان (CLI) هوشمند برای دیپلوی پروژه‌های لاراول روی هاست اشتراکی از طریق FTP/FTPS با نسخه‌گذاری خودکار مبتنی بر گیت.

### ویژگی‌ها
- 🏷️ **نسخه‌گذاری خودکار**: شماره نسخه از تعداد کامیت‌های گیت (`git rev-list --count HEAD`) محاسبه شده و در فایل `config/app_version.php` نوشته می‌شود.
- 🔄 **آپلود هوشمند**: با بررسی وضعیت تغییرات (ذخیره‌شده در `.last_deployed`)، فقط فایل‌های تغییریافته نسبت به آخرین دیپلوی آپلود خواهند شد.
- 🗂️ **مسیریابی دوگانه**: فایل‌های پابلیک پروژه (در پوشه `public/`) را به پوشه روت عمومی هاست و بقیه هسته لاراول را به یک پوشه جداگانه هدایت می‌کند (مناسب ساختار هاست‌های اشتراکی).
- ⚡ **بیلد خودکار**: قبل از آغاز فرآیند آپلود، دستور `npm run build` را در سیستم شما اجرا می‌کند.
- 🔒 **امنیت بالا**: فایل‌های حساسی مانند `.env` و فایل تنظیمات دیپلوی به‌طور خودکار فیلتر شده و هرگز آپلود نخواهند شد.
- 🛡️ **قفل همزمانی**: از اجرای همزمان دو عملیات دیپلوی روی پروژه جلوگیری می‌کند.
- 👀 **حالت پیش‌نمایش (Dry Run)**: امکان دیدن لیست فایل‌ها و مسیر نهایی ریموت آن‌ها بدون اتصال به FTP.

### راهنمای نصب

ابتدا مطمئن شوید [Node.js](https://nodejs.org/) (نسخه ۱۸ یا بالاتر) روی سیستم شما نصب است.

ابزار را به صورت سراسری (گلوبال) نصب کنید تا در همه پروژه‌هایتان در دسترس باشد:

```bash
npm install -g laravel-ftp-deploy
```

پس از نصب، دستور `laravel-ftp-deploy` در خط فرمان سیستم شما از هر مسیری قابل اجراست.

**بدون نیاز به ثبت‌نام** — مشخصات FTP که در فایل `deploy.config.json` وارد می‌کنید، به‌صورت امن و جداگانه برای هر پروژه استفاده می‌شود.

### نحوه استفاده

خط فرمان را در پوشه اصلی پروژه لاراول خود باز کنید:

1. ساخت فایل‌های پیکربندی اولیه:
   ```bash
   laravel-ftp-deploy init
   ```
   این دستور فایل `deploy.config.json` و `config/app_version.php` را ساخته و همچنین ورودی‌های لازم را به `.gitignore` پروژه شما اضافه می‌کند.

2. فایل پیکربندی `deploy.config.json` را باز کرده و مشخصات FTP و مسیرهای سرور را تنظیم کنید:
   ```json
   {
     "ftp": { "host": "ftp.example.com", "port": 21, "user": "username", "password": "password", "secure": true },
     "remote": { "root": "/path/to/laravel-root", "public": "/path/to/public_html" },
     "build": { "command": "npm run build", "skip": false },
     "exclude": ["node_modules/**", "vendor/**", "storage/logs/**"],
     "versionFile": { "path": "config/app_version.php", "format": "1.0.{commitCount}" }
   }
   ```
   *نکته: در بخش `remote.root` مسیر اصلی پروژه لاراول و در `remote.public` مسیر پوشه عمومی هاست اشتراکی خود (که معادل `public/` لوکال است) را وارد نمایید.*

3. اجرای دیپلوی پروژه:
   ```bash
   laravel-ftp-deploy deploy
   ```

### راهنمای دستورات
```bash
laravel-ftp-deploy status                    # نمایش خلاصه تغییرات از آخرین دیپلوی بدون آپلود
laravel-ftp-deploy deploy                    # اجرای بیلد و آپلود فایل‌های تغییریافته
laravel-ftp-deploy deploy --dry-run          # پیش‌نمایش مسیر و فایل‌های آپلودی بدون ارسال واقعی
laravel-ftp-deploy deploy --force-upload     # آپلود مجدد تمام فایل‌های پروژه به صورت اجباری
laravel-ftp-deploy deploy --skip-build       # اجرا نکردن دستور بیلد لوکال
laravel-ftp-deploy deploy --prune            # حذف فایل‌های حذف شده محلی از روی سرور FTP
laravel-ftp-deploy deploy --yes              # تایید خودکار تمامی سوالات هنگام اجرای دیپلوی
```
