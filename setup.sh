#!/bin/bash
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
CYAN='\033[0;36m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

echo -e "${CYAN}═══════════════════════════════════════════════${NC}"
echo -e "${CYAN}  🎵 Custom Discord Soundboard — Setup${NC}"
echo -e "${CYAN}═══════════════════════════════════════════════${NC}"
echo ""

# ── 1. Python dependencies ─────────────────────────────────────────
echo -e "${GREEN}[1/4]${NC} Installing Python dependencies..."
cd "$SCRIPT_DIR/server"
python3 -m pip install -r requirements.txt --quiet
echo -e "  ✓ Python packages installed"

# ── 2. Check for ffmpeg ────────────────────────────────────────────
echo ""
echo -e "${GREEN}[2/4]${NC} Checking for ffmpeg..."
if command -v ffmpeg &>/dev/null; then
    echo -e "  ✓ ffmpeg found"
else
    echo -e "  ${YELLOW}Installing ffmpeg via Homebrew...${NC}"
    brew install ffmpeg
    echo -e "  ✓ ffmpeg installed"
fi

# ── 3. Check for BlackHole (virtual audio cable) ──────────────────
echo ""
echo -e "${GREEN}[3/4]${NC} Checking for virtual audio cable..."
if system_profiler SPAudioDataType 2>/dev/null | grep -qi "BlackHole"; then
    echo -e "  ✓ BlackHole detected"
else
    echo -e "  ${YELLOW}⚠ BlackHole not detected!${NC}"
    echo ""
    echo "  BlackHole is a free virtual audio driver that routes sound into Discord."
    echo "  Install it with:"
    echo ""
    echo -e "    ${CYAN}brew install blackhole-2ch${NC}"
    echo ""
    echo "  After installing:"
    echo "    1. Open System Settings → Sound"
    echo "    2. In Discord Voice Settings, set Input Device to 'BlackHole 2ch'"
    echo "    3. In the Soundboard Manager (http://localhost:18732),"
    echo "       set Output Device to 'BlackHole 2ch'"
    echo ""
    read -p "  Press Enter to continue setup (you can install BlackHole later)..."
fi

# ── 4. Vencord plugin ─────────────────────────────────────────────
echo ""
echo -e "${GREEN}[4/4]${NC} Setting up Vencord plugin..."

VENCORD_SRC="$SCRIPT_DIR/vencord-src"

if [ -d "$VENCORD_SRC" ]; then
    echo -e "  Found existing Vencord source at $VENCORD_SRC"
else
    echo -e "  Cloning Vencord source..."
    git clone https://github.com/Vendicated/Vencord.git "$VENCORD_SRC" --depth 1
    echo -e "  ✓ Cloned Vencord"
fi

# Create userplugins dir and symlink our plugin
mkdir -p "$VENCORD_SRC/src/userplugins"
if [ -L "$VENCORD_SRC/src/userplugins/customSoundboard" ]; then
    rm "$VENCORD_SRC/src/userplugins/customSoundboard"
fi
ln -sf "$SCRIPT_DIR/plugin/customSoundboard" "$VENCORD_SRC/src/userplugins/customSoundboard"
echo -e "  ✓ Plugin linked"

# Install Vencord dependencies and build
cd "$VENCORD_SRC"
if ! command -v pnpm &>/dev/null; then
    echo -e "  ${YELLOW}Installing pnpm...${NC}"
    npm install -g pnpm
fi

echo -e "  Installing Vencord dependencies..."
pnpm install --frozen-lockfile 2>/dev/null || pnpm install
echo -e "  Building Vencord with custom plugin..."
pnpm build

echo ""
echo -e "  ${YELLOW}Now inject Vencord into Discord:${NC}"
echo -e "    ${CYAN}cd $VENCORD_SRC && pnpm inject${NC}"
echo -e "  (Select your Discord installation when prompted)"

# ── Done ───────────────────────────────────────────────────────────
echo ""
echo -e "${CYAN}═══════════════════════════════════════════════${NC}"
echo -e "${GREEN}  ✓ Setup complete!${NC}"
echo -e "${CYAN}═══════════════════════════════════════════════${NC}"
echo ""
echo "  To start the soundboard server:"
echo -e "    ${CYAN}cd $SCRIPT_DIR && python3 server/main.py${NC}"
echo ""
echo "  Then open the manager at: http://localhost:18732"
echo "  Upload sounds there, and they'll appear in Discord's soundboard!"
echo ""
echo "  Quick checklist:"
echo "    □ BlackHole installed (brew install blackhole-2ch)"
echo "    □ Output device set to BlackHole in soundboard manager"
echo "    □ Discord input device set to BlackHole in Voice Settings"
echo "    □ Vencord injected (pnpm inject) and CustomSoundboard enabled"
echo ""
