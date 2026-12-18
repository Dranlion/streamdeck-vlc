# Stream Deck VLC Control
A Stream Deck plugin that lets you remotely control the VLC media player.

## Requirements
Installed and running [VLC media player](https://www.videolan.org/vlc/).  
To be able to remotely control the VLC media player, it is required that VLC is running with enabled Webinterface access.

Stream Deck 7.1 or later.

## Platforms
This plugin supports Windows 10 or later and macOS 13 or later. The Delete Media key is only available on Windows.

## Keys
| Key | What it does |
| --- | --- |
| Title | Shows the title of the current media, or its file name |
| Play, Pause, Play / Pause, Next, Previous, Volume Up, Volume Down | As named |
| Skip Backward, Skip Forward | Jumps by 10, 20 or 30 seconds (key setting) |
| Delete Media | Deletes the media being played, once the key has been **held for 3 seconds** |

### Delete Media
Releasing the key before the end of the countdown cancels. VLC first moves on to the next item, or stops when there is none, because Windows can't delete a file that is open. Nothing is deleted if the media changes during the countdown.

The key has three modes:
+ **To the recycle bin** (default). Network drives and USB sticks have no recycle bin: the key then refuses to delete.
+ **Permanent**. There is no way back. Also works on network drives.
+ **From the playlist only**. The file stays on the disk.

Everything goes through VLC's web interface, which gives the path of the file; the plugin itself deletes the file. Stream Deck and VLC therefore have to run on the same computer for this key.

## Installing the plugin
Download [com.rgpaul.vlc.streamDeckPlugin](release/com.rgpaul.vlc.streamDeckPlugin) and double-click it.

## Installing on Windows

### Activating the Web Interface
To activate the web interface, click the Tools menu in VLC and select Preferences.  
Click the All option under Show settings to view VLC’s advanced settings. Scroll down in the list of advanced settings and select Main interfaces under the Interface header.  
Click the Web checkbox to enable the HTTP interface.  
Click on LUA under the Main interfaces. Set a password under the LUA-HTTP settings.  
Save your settings and restart VLC. Each time you start VLC, the web server will be started in the background – Windows will prompt you to allow VLC firewall access when you restart it, indicating that the web server is running.

### Configuring Stream Deck VLC Control
1. In your stream deck configuration manager, add a VLC Control button.
2. Click on this button, and set the following parameters, replacing password with the password you previously set.
    + Host: localhost
    + Port: 8080
    + Password: {PASSWORD SET IN VLC}

## Installing on macOS

### Activating VLC Web Interface
1. Go to VLC > Preferences > Interface. There is a section named "HTTP web interface", enable the checkbox for the interface, and set a password. The password is required. 
2. Restart VLC player
3. Ensure you have enabled the player by going to http://localhost:8080 in your web browser. Leave the username blank, and use the password you set. If you see a VLC player menu come up, you have successfully enabled the VLC Web interface.

### Configuring Stream Deck VLC Control
1. In your stream deck configuration manager, add a VLC Control button.
2. Click on this button, and set the following parameters, replacing password with the password you previously set.
    + Host: localhost
    + Port: 8080
    + Password: {PASSWORD SET IN VLC}

## Development
The plugin is written in TypeScript with the official [Stream Deck SDK](https://docs.elgato.com/streamdeck/sdk/introduction/getting-started). You need [Node.js](https://nodejs.org) 24.
```
npm install
npm run build                                    # builds com.rgpaul.vlc.sdPlugin/bin
npx streamdeck link com.rgpaul.vlc.sdPlugin      # runs the plugin from this folder
npm run watch                                    # rebuilds on change; then: npx streamdeck restart com.rgpaul.vlc
npm test
npm run pack                                     # creates dist/com.rgpaul.vlc.streamDeckPlugin
```

GitHub Actions builds and tests every push. To release a version, update it in `manifest.json` and `package.json`, then publish a release on GitHub: the plugin gets attached to it automatically.

## Troubleshooting
1. Check that you can connect and control the VLC-Player via your Webbrowser.
2. Look at the latest file in the `logs` folder of the plugin (`%APPDATA%\Elgato\StreamDeck\Plugins\com.rgpaul.vlc.sdPlugin\logs` on Windows).
3. Sometimes the Stream Deck has problems communicating with a plugin. Restarting the computer fixes the problem.

## Contributors
+ [Ralph-Gordon Paul](https://github.com/RGPaul): original plugin
+ [Dranlion](https://github.com/Dranlion): version 2 (design, new keys, testing)
+ [Claude](https://claude.com) (Anthropic's AI): version 2 (code)

The authors of the changes made to version 1 are in the [commit history](https://github.com/Dranlion/streamdeck-vlc/commits).

## Licence
Stream Deck VLC Control is licenced under [The MIT License (MIT)](LICENSE) and is not officially associated with Elgato or the VideoLAN Organization.

Stream Deck and VLC are trademarks or registered trademarks of [Elgato](https://www.elgato.com/en) and the [VideoLAN Organization](https://www.videolan.org/videolan/) respectively.
