-- CFX Settings
fx_version 'cerulean'
game 'gta5'

-- Resource Information
author 'Ewe Framework'
description 'UI'
url 'https://www.eweframework.dev'
version '0.0.1'

-- Manifest
shared_scripts {
    'config.lua'
}

client_scripts {
    'client/context.lua',
    'client/icons.lua',
    'client/menu.lua',
    'client/main.lua'
}

ui_page 'web/index.html'

files {
    'web/overlays.js',
    'web/overlays.css',
    'web/context.js',
    'web/context.css',
    'web/lucide.woff2',
    'web/LICENSE-lucide.txt',
    'web/index.html',
    'web/inter.woff2',
    'web/LICENSE-inter.txt',
    'web/style.css',
    'web/colour.js',
    'web/calendar.js',
    'web/app.js'
}