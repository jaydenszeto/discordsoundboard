#!/bin/bash
RESOURCES="/Applications/Discord.app/Contents/Resources"

# Remove quarantine so macOS lets us write
xattr -rd com.apple.quarantine /Applications/Discord.app 2>/dev/null

# Create the Vencord loader
mkdir -p "$RESOURCES/app.asar"
cat > "$RESOURCES/app.asar/package.json" << 'EOF'
{"name":"discord","main":"index.js"}
EOF
cat > "$RESOURCES/app.asar/index.js" << 'EOF'
require(require("path").join(require("os").homedir(), "Library", "Application Support", "Vencord", "dist", "patcher.js"));
EOF

echo "✅ Done! Discord is fixed with Vencord + CustomSoundboard."
