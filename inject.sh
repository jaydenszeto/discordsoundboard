#!/bin/bash
set -e

DISCORD_RESOURCES="/Applications/Discord.app/Contents/Resources"
VENCORD_DIST="/Users/Jayden/discordsoundboard/vencord-src/dist"

echo "🔧 Injecting Vencord into Discord..."

# Check Discord is not running
if pgrep -x Discord > /dev/null 2>&1; then
    echo "❌ Discord is running. Please quit Discord first (Cmd+Q), then run this again."
    exit 1
fi

# Check Discord exists
if [ ! -d "$DISCORD_RESOURCES" ]; then
    echo "❌ Discord not found at /Applications/Discord.app"
    exit 1
fi

# Backup original app.asar if not already done
if [ -f "$DISCORD_RESOURCES/app.asar" ] && [ ! -f "$DISCORD_RESOURCES/_app.asar" ]; then
    echo "  Backing up original app.asar..."
    mv "$DISCORD_RESOURCES/app.asar" "$DISCORD_RESOURCES/_app.asar"
elif [ -f "$DISCORD_RESOURCES/app.asar" ] && [ -f "$DISCORD_RESOURCES/_app.asar" ]; then
    echo "  Removing old patched app.asar..."
    rm -rf "$DISCORD_RESOURCES/app.asar"
fi

# Create the loader
echo "  Creating Vencord loader..."
mkdir -p "$DISCORD_RESOURCES/app.asar"

cat > "$DISCORD_RESOURCES/app.asar/index.js" << 'LOADER'
require("$VENCORD_DIST/patcher.js");
LOADER

# Fix the path in the loader (replace placeholder with actual path)
sed -i '' "s|\\\$VENCORD_DIST|$VENCORD_DIST|g" "$DISCORD_RESOURCES/app.asar/index.js"

cat > "$DISCORD_RESOURCES/app.asar/package.json" << 'PKG'
{
    "name": "discord",
    "main": "index.js"
}
PKG

echo "✅ Vencord injected successfully!"
echo "   Start Discord and enable CustomSoundboard in Vencord settings."
