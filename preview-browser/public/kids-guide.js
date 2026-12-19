/* EffectCraft Studio — Plain-English ("Teach Like I'm 4") Guide & Preset Translator */
(function () {
  window.KIDS_CATEGORY_NOTES = {
    "All": "All 339+ video tricks (343 on Canary) in one place. Use Search or Ctrl+Space Spotlight to jump anywhere fast.",
    "Templates": "Ready-made mini scenes! Drops titles, cards, phone pop-ups, newspapers, or 3D photo wheels onto your video in 1 click.",
    "Creator Styles": "Famous YouTuber & TikTok looks in 1 click (glow, colors, shake, texture, vibe).",
    "Typography": "Big moving words for your screen — popping, bouncing, sliding, counting up, or highlighting.",
    "Motion & Rig": "Makes still pictures move, bounce, shake, float in 3D, or snap to drum beats without math.",
    "Cinematography": "Movie color paint & camera lens light (film glow, dreamy blurred lights, vintage grain, day-to-night look).",
    "Trending & VFX": "Superpower visual magic: fire blasts, lightning bolts, glowing laser outlines, glitch tears, glass shatter, rain & smoke.",
    "Transitions": "Cool jumps between two video clips: fast whooshes, camera flashes, burning paper, or breaking glass.",
    "Favorites": "Things you clicked the ★ star on so you never lose your favorite effects.",
    "Recent": "The last effects you tried or put on your video."
  };

  window.KIDS_GUIDE_DATA = [
    // === 1. THE 3-STEP BASICS ===
    {
      group: "basics",
      badge: "Step 1-2-3",
      title: "How To Use This Whole App in 10 Seconds",
      likeIm4: "Think of EffectCraft like a blank piece of paper, and THIS browser like your big box of stickers, glow paint, and sound toys.",
      usedFor: "Making your first cool video without learning scary video-editing buttons.",
      steps: [
        "1. First, put your video or photo inside EffectCraft (or click 'Add Test Video' at the top right to practice!).",
        "2. Click any picture box in 'Looks & Templates'. Hover your mouse on it to see a tiny movie of what it does.",
        "3. Click the big blue 'Put On My Video' button on the right. Made a mistake? Click 'Undo (Oops!)'."
      ],
      action: { label: "Go to Looks & Templates", view: "presets" }
    },
    {
      group: "basics",
      badge: "Your Photos",
      title: "How Do I Put MY OWN Photos/Videos Inside a Template?",
      likeIm4: "Templates start with sample pictures. Think of a picture frame where you swap out the fake family photo for your own photo!",
      usedFor: "Carousels, 3D Ferris Wheels, Polaroids, Bento Grids, News Cards, Phone Screens, Tier Lists, Case Files.",
      steps: [
        "1. Click 'Photos & Video' at the top bar -> pick a picture -> click 'Pin For Slots' (OR click 'My Local / Pinterest Folder' to load your desktop folder!).",
        "2. Come back to 'Looks & Templates', pick your template, and scroll right panel down to 'Media Slots'.",
        "3. Click 'Use Pinned' next to Slot A / Slot B — OR click 'Fill All Template Slots from Moodboard' to fill all photos at once!"
      ],
      action: { label: "Open Photos & Video", view: "media" }
    },
    {
      group: "basics",
      badge: "First Click",
      title: "What Does 'Load 68 Effects' Do? Why Do Some Glows Need It?",
      likeIm4: "Think of turning on the power switch for your paintbrush box. Without flipping it ON, EffectCraft cannot draw fire, deep glow, ACES film color, IMAX 65mm grain, or sci-fi portals.",
      usedFor: "Unlocking all 68 custom visual filters (Deep Glow, ACES Lab, IMAX 65mm, Portals, Hex Shields, Burning Paper, Fire, Lens Bokeh, 3D Film Color).",
      steps: [
        "1. Look at the top right button: 'Load 68 Effects' (next to Undo).",
        "2. Click it once after opening EffectCraft (or wait 2 seconds — our Auto-Loader turns them on automatically when EffectCraft boots!).",
        "3. Now every glow, film look, and VFX filter works instantly."
      ],
      action: { label: "Click Load 68 Effects", clickId: "loadPluginsBtn" }
    },

    // === 2. TOP TABS (THE 9 ROOMS) ===
    {
      group: "tabs",
      badge: "Tab 1",
      title: "Looks & Templates (Main Toy Box)",
      likeIm4: "The big shelf with 301+ cool filters, Hollywood VFX, Nike/Apple brand ads, animated words, camera shakes, and viral templates.",
      usedFor: "Every day editing: pick one look, tweak 3 easy sliders on the right, and drop it onto your clip.",
      steps: [
        "1. Click a category tab (like 'Templates' or 'Cinematography') or type a word like 'glow' in Search.",
        "2. Drag the 'Before / After' bar like a window wiper to see the difference.",
        "3. Click 'Sneak Peek (Safe)' to test it on 1 frame, or 'Put On My Video' to apply it!"
      ],
      action: { label: "Open Looks & Templates", view: "presets" }
    },
    {
      group: "tabs",
      badge: "Tab 2",
      title: "Starter Kits (Edit Recipes & Practice Sandboxes)",
      likeIm4: "Instead of cooking from scratch, these are 'Happy Meal' boxes! You get Step 1 Look -> Step 2 Titles -> Step 3 Transitions -> Step 4 Sounds all grouped by vibe.",
      usedFor: "Beginners making Documentary, Viral Reels, Anime Velocity, Travel Vlogs, SaaS Ads, Gaming, or Desi Comedy edits.",
      steps: [
        "1. Top section ('Starter Sandboxes'): click 1 button to auto-build a whole 10-second practice video you can mess with!",
        "2. Scroll down to 'Edit Recipes': pick a style (like 'MagnatesMedia Documentary').",
        "3. Click 'Load Colors & Font' then click the preset chips inside Steps 1 to 4 in order!"
      ],
      action: { label: "Open Starter Kits", view: "recipes" }
    },
    {
      group: "tabs",
      badge: "Tab 3",
      title: "Beats & Speed (Timing, Bezier Curves & Rhythm)",
      likeIm4: "Drops little bookmark pins on every drum BOOM in your music so your clips jump on the beat! Plus squishy/snappy movement buttons AND a visual drag-curve graph.",
      usedFor: "Beat-synced reels, car/anime edits, Match-Cuts, and shaping custom slow-fast easing curves cleanly.",
      steps: [
        "1. Drop an MP3/WAV song -> click 'Push Beat Markers to Comp' to mark every beat on the timeline.",
        "2. Select video clips -> click 'Snap Cuts Sequentially to Beats' or 'Add Scale Pulse Hit at Beats'.",
        "3. Want instant pro curves? Click 'Apple Smooth' or 'Snappy Whip' — or drag the green/pink dots inside 'Interactive Cubic-Bezier Curve Editor' and click Apply!"
      ],
      action: { label: "Open Beats & Speed", view: "rhythm" }
    },
    {
      group: "tabs",
      badge: "Tab 4",
      title: "Camera & Cut Out People",
      likeIm4: "Two superpowers: (Left side) A smooth movie camera dolly so turns never wobble. (Right side) Magic scissors to poke any person and cut them out with NO green screen!",
      usedFor: "3D flying carousels, putting words behind a person, blurred oval face frames, and stabilizing shaky phone videos.",
      steps: [
        "1. Camera views: click '2 Screens (Cam + Top)' so you see your camera from above like a map.",
        "2. Smooth Camera: choose 'Smooth Turn + Zoom In' and click 'Create Smooth Camera', then nudge with Turn Left / Move Closer buttons.",
        "3. Magic Cutout: click '1. Grab Frame' -> click right on your person in the picture -> click '3. Cut Out Subject'!"
      ],
      action: { label: "Open Camera & Cutout", view: "camroto" }
    },
    {
      group: "tabs",
      badge: "Tab 5",
      title: "Sound Effects (77 Free No-Copyright Sounds)",
      likeIm4: "A giant soundboard full of camera clicks, whooshes, brand fizz pops, snack crunches, sci-fi portals, bass booms, paper rips, meme sounds, and Indian/Desi sounds.",
      usedFor: "Making boring silent edits sound punchy and professional with zero YouTube copyright trouble.",
      steps: [
        "1. Click a category (Camera, Doc & Paper, VFX, Meme, Hindi/Desi, Whoosh).",
        "2. Click Play on any sound to listen first.",
        "3. Put the timeline blue line where you want the sound, then click 'Drop Sound at Playhead'!"
      ],
      action: { label: "Open Sound Effects", view: "sfx" }
    },
    {
      group: "tabs",
      badge: "Tab 6",
      title: "Auto Captions (Words On Screen)",
      likeIm4: "Paste what you spoke in your video, pick a colorful style, and this robot drops popping word cards on your screen in perfect order.",
      usedFor: "Hormozi-style big yellow/white captions for Reels, Shorts, and TikToks.",
      steps: [
        "1. Paste your script (or click 'Load .SRT File' / 'Sample Script').",
        "2. Choose 2 words per card, pick 'Hormozi Highlight', pick your favorite highlight color.",
        "3. Click 'Build Timed Captions at Playhead'!"
      ],
      action: { label: "Open Auto Captions", view: "caps" }
    },
    {
      group: "tabs",
      badge: "Tab 7",
      title: "Save Video (Export)",
      likeIm4: "Turns your EffectCraft project into a finished MP4 video file ready for Instagram, TikTok, or YouTube — no confusing codec math!",
      usedFor: "Saving final videos when you are done editing.",
      steps: [
        "1. Click 'Clean Up & Prepare' at the top — it turns off Draft Mode and hides red Safe Zone boxes automatically!",
        "2. Click 'Export Vertical MP4' (Reels/TikTok) OR 'Export YouTube MP4'.",
        "3. Wait for the progress bar, then click 'Open Output Folder' to grab your video."
      ],
      action: { label: "Open Save Video", view: "export" }
    },
    {
      group: "tabs",
      badge: "Tab 8",
      title: "My Saved (Packs & .ecpack Bundles)",
      likeIm4: "Your personal locker! Changed a title's color and font to match your channel? Click 'Save Pack' once and reuse it forever in 1 click.",
      usedFor: "Saving custom preset settings or importing shared '.ecpack' files from friends.",
      steps: [
        "1. Customize any effect on 'Looks & Templates' -> click the small 'Save Pack' button above the sliders.",
        "2. Open 'My Saved' anytime to apply your custom version with one click.",
        "3. Have a '.ecpack' file from someone else? Drag and drop it right here!"
      ],
      action: { label: "Open My Saved", view: "mogrt" }
    },
    {
      group: "tabs",
      badge: "Tab 9",
      title: "Photos & Textures (Media Board)",
      likeIm4: "Your craft supply closet! Free stock photos, videos, wrinkled paper, masking tape, film frames — AND a door to open your own PC/Pinterest folders.",
      usedFor: "Dropping backgrounds, tactile paper overlays, or swapping your own photos into 3D carousels.",
      steps: [
        "1. Browse 'Starter Pack' or 'Editorial Textures' (free wrinkled paper, tape, 35mm frames, dust!).",
        "2. Or click 'My Local / Pinterest Folder' -> paste your PC folder path -> click 'Load Folder'.",
        "3. Click 'Pin For Slots' to put that photo inside any template!"
      ],
      action: { label: "Open Photos & Textures", view: "media" }
    },

    // === 3. TOP BUTTONS & TOOLBAR TOOLS ===
    {
      group: "buttons",
      badge: "Top Bar",
      title: "Colors & Font (Project Brand Kit)",
      likeIm4: "Pick YOUR favorite font + 2 favorite colors ONCE. Then every new title, caption, or graphic you add wears your channel colors automatically!",
      usedFor: "Keeping a consistent creator look without retyping hex color codes 50 times.",
      steps: [
        "1. Click 'Colors & Font' in the top bar.",
        "2. Pick your Font, Primary color, and Accent color.",
        "3. Tick the box 'Apply Brand Kit to Presets'. Done!"
      ],
      action: { label: "Toggle Colors & Font", clickId: "brandKitToggleBtn" }
    },
    {
      group: "buttons",
      badge: "Top Bar",
      title: "Auto Sound: ON (Auto-SFX)",
      likeIm4: "Every time you put a transition, popup card, or fire blast on your video, the app automatically drops a matching whoosh/click/boom sound under it!",
      usedFor: "Saving hours of searching for matching sound effects.",
      steps: [
        "1. Leave 'Auto Sound: ON' turned on if you want automatic sound drops.",
        "2. Click it once to turn OFF if you want silent effects only.",
        "3. Change loudness inside 'Colors & Font -> Auto-SFX Vol' (-6 dB is ideal)."
      ],
      action: { label: "Go to Sound Settings", view: "sfx" }
    },
    {
      group: "buttons",
      badge: "Speed & Fix",
      title: "Draft Mode (Stop Video Lag While Editing!)",
      likeIm4: "Is EffectCraft lagging or stuttering because you stacked heavy glow/blur/fire? Draft Mode temporarily pauses heavy blurs and lowers preview sharpness so playback stays smooth!",
      usedFor: "Fast editing on laptops or big 4K timelines.",
      steps: [
        "1. Click 'Speed & Fix' in the top bar -> click 'Draft Mode: OFF' to turn it ON.",
        "2. Edit smoothly! You will see a yellow reminder banner at the top.",
        "3. Before saving your final video, click 'Turn Off' on that yellow banner (or Export cleans it for you automatically)."
      ],
      action: { label: "Open Speed & Fix Bar", clickId: "toolsToggleBtn" }
    },
    {
      group: "buttons",
      badge: "Speed & Fix",
      title: "Tidy Timeline, Safe Zones, Flip Aspect & Fix My Comp",
      likeIm4: "Four magic clean-up buttons: organize messy layers with colors, show TikTok/Reels button zones so your text doesn't get covered, flip horizontal <-> vertical, and auto-fix mistakes!",
      usedFor: "Converting YouTube horizontal videos to Reels (9:16), avoiding UI overlap, and fixing loud clipped audio or black edges after camera shake.",
      steps: [
        "1. Click 'Speed & Fix' in the top toolbar.",
        "2. Pick 'Reels / Shorts (9:16)' under Safe Zone -> click 'Set Guide' to see red danger zones (hide before export!).",
        "3. Click '9:16' to reshape your video for Reels, or 'Fix My Comp (Health Check)' -> '1-Click Fix All' to automatically repair clipped sound & black edges!"
      ],
      action: { label: "Open Speed & Fix Bar", clickId: "toolsToggleBtn" }
    },
    {
      group: "buttons",
      badge: "3-Tier UX",
      title: "Simple Tier vs Creator Pro vs Cinema Studio",
      likeIm4: "Simple Tier hides scary math knobs and shows only 3-5 clear sliders with kid-friendly descriptions. Creator Pro shows all sliders, SVG Logo Importer & Bezier Curves. Cinema Studio shows EVERYTHING — including Hollywood Film Scopes.",
      usedFor: "Keeping the workspace calm for beginners, unlocking Pro templates for creators, and letting colorists & VFX pros inspect live RGB Scopes.",
      steps: [
        "1. Keep 'Simple' selected while learning — only essential sliders & plain English tips appear.",
        "2. Click 'Creator Pro' to unlock full template sliders, Bezier Curve Editor & SVG Logo Drop.",
        "3. Click 'Cinema Studio' to inspect Live Video Scopes and technical Film Lab parameters."
      ],
      action: { label: "Try Creator Pro Tier", clickId: "tierCreatorBtn" }
    },
    {
      group: "buttons",
      badge: "Hotkey O",
      title: "Shortcut Wheel (Quick Ring — Press O)",
      likeIm4: "A round pie-menu popup that appears right on screen when you press the letter O on your keyboard!",
      usedFor: "Reaching Smooth Camera, Cutout, Sound, Captions, and Undo without moving your eyes across the toolbar.",
      steps: [
        "1. Click outside any text box and press the 'O' key on your keyboard (or click 'Shortcut Wheel (O)').",
        "2. Click any wedge on the circle.",
        "3. Click the dark area outside to close it."
      ],
      action: { label: "Open Shortcut Wheel", clickId: "orbitBtn" }
    },
    {
      group: "buttons",
      badge: "Ctrl+Space",
      title: "Spotlight Search Bar (Find Anything in 1 Second)",
      likeIm4: "A magic search popup (just like pressing Search on an iPhone or Mac) that searches EVERY preset, shader, movie color, sound, and button at once!",
      usedFor: "Pressing Ctrl+Space -> typing 'imax', 'portal', 'nike', or 'tidy' -> hitting Enter to run it immediately without scrolling!",
      steps: [
        "1. Press Ctrl+Space (or click 'Search (Ctrl+Space)' in the top toolbar).",
        "2. Type a few letters of what you want.",
        "3. Press Enter to apply right now, or Shift+Enter to open its sliders first!"
      ],
      action: { label: "Open Spotlight Search", clickId: "spotlightBtn" }
    },
    {
      group: "buttons",
      badge: "SVG Logo",
      title: "Import Any SVG Brand Logo -> Native Shapes (Overlord Lite)",
      likeIm4: "Turns any crisp vector .svg brand logo (Nike swoosh, app icon, star badge) straight into sharp animated EffectCraft shapes instead of blurry PNGs!",
      usedFor: "Commercial client ads, SaaS promos, clean vector logo reveals, and crisp scaling at 4K+.",
      steps: [
        "1. Click 'Colors & Font' in the top toolbar -> click 'Import SVG Logo'.",
        "2. Drop an .svg file, click 'Load Demo Badge', or paste <svg> markup.",
        "3. Click 'Build Native Shape Layers in Comp' — every shape appears parented to a clean master control!"
      ],
      action: { label: "Open Colors & Font", clickId: "brandKitToggleBtn" }
    },
    {
      group: "buttons",
      badge: "Pro Cuts",
      title: "Match-Cut Aligner, Cinema Lab & Blockbuster VFX",
      likeIm4: "Hollywood & agency studio tools made simple: ghostly see-through overlay to line up two shots for viral jump cuts, IMAX 65mm film look, green-screen hair keyer, spark portals, and beverage condensation!",
      usedFor: "Seamless sneaker/car match cuts (Nike style), Nolan/IMAX cinema grading, clean green-screen hair extraction, and sparkling hero portals.",
      steps: [
        "1. Search 'Match-Cut', 'IMAX 65mm', 'ACES', 'IBK', or 'Portal' inside Spotlight (Ctrl+Space).",
        "2. Pick your preset or try the 2 new Starter Kits: 'Hollywood Cinema & Marvel VFX' or 'Global Commercial Brand Pack'!",
        "3. Adjust the <=5 easy sliders and click 'Put On My Video'."
      ],
      action: { label: "Open Starter Kits", view: "recipes" }
    },

    // === 4. EXTRA PRO TOOLS (6 OPT-IN MODULES) ===
    {
      group: "modules",
      badge: "Module 1",
      title: "Time-Magic Effects (ABI-2) — Extra Tools",
      likeIm4: "Normal effects only look at 1 frozen picture at a time. Time-Magic looks at the frame BEFORE and AFTER, so it knows which way things are moving!",
      usedFor: "Real camera motion blur, cleaning noisy night video without blurring faces, real motion-melting datamosh, and glowing movement trails. (Needs Canary v0.26+).",
      steps: [
        "1. Click 'Extra Tools (0)' at the top bar.",
        "2. If your EffectCraft host is v0.26+, click Enable next to 'Time-Magic Effects'.",
        "3. The 4 extra time-based presets appear automatically inside 'Looks & Templates'!"
      ],
      action: { label: "Open Extra Tools List", clickId: "modulesBtn" }
    },
    {
      group: "modules",
      badge: "Module 2",
      title: "Offline AI Video Helpers (AI Sidecar — 8 Local Models)",
      likeIm4: "8 tiny smart robots that run right on your computer (zero cloud, zero monthly fees): captions + silence cutter, 3D depth backgrounds, hair cutouts, drum stems, slow-mo, scene relighting, object/wire eraser, and 4K crisp upscaler!",
      usedFor: "Cleaning mistakes automatically: erasing boom mics/tripods (ProPainter), adding warm rim lights coherently (Light-A-Video), and sharpening blurry clips to 4K (SeedVR2).",
      steps: [
        "1. Click 'Extra Tools' -> Enable 'Offline AI Video Helpers'.",
        "2. Click the new 'AI Studio' tab at the top.",
        "3. Pick any job (you can test right away with Dry-Run Fallback or download open weights once) -> click 'Import to Comp'!"
      ],
      action: { label: "Open Extra Tools List", clickId: "modulesBtn" }
    },
    {
      group: "modules",
      badge: "Module 3",
      title: "3D Objects, Gravity Physics & Cartoon Rigger — Extra Tools",
      likeIm4: "Three awesome toy rooms: (A) Spin real 3D objects/models, (B) Drop shapes & words so they bounce off the floor with real gravity, (C) Hook up a cartoon character whose eyes blink, hair bounces, and mouth moves to speech!",
      usedFor: "3D tech showcases, bouncy physics reels, and faceless talking avatar channels.",
      steps: [
        "1. Click 'Extra Tools' -> Enable '3D Objects, Gravity Physics & Cartoon Rigger'.",
        "2. Click the new '3D & Physics' tab.",
        "3. Play in the sandbox preview -> click 'Bake' or 'Render' to send it straight into EffectCraft in 1 undoable click!"
      ],
      action: { label: "Open Extra Tools List", clickId: "modulesBtn" }
    },
    {
      group: "modules",
      badge: "Module 4",
      title: "Visual Effect Mixer & Scene Builder (Node Graph) — Extra Tools",
      likeIm4: "Connect visual effects together with wires like Lego pipes, put 3 simple big sliders on the front, and save it as a shareable '.ecpack' file!",
      usedFor: "Combining multiple custom effects into 1 button, OR building huge 200-layer projects in 1 second without lagging.",
      steps: [
        "1. Click 'Extra Tools' -> Enable 'Visual Effect Mixer'.",
        "2. Click 'Node Graph' tab -> add two effects -> wire them together -> click 'Apply Chain'.",
        "3. Or export a shareable '.ecpack' zip bundle!"
      ],
      action: { label: "Open Extra Tools List", clickId: "modulesBtn" }
    },
    {
      group: "modules",
      badge: "Module 5",
      title: "Plain-English AI Helper (Co-Director) — Extra Tools",
      likeIm4: "Instead of clicking 6 different buttons yourself, tell this helper: 'Turn my video into vertical 9:16, add 128 BPM beats, and fix mistakes!' and watch it build a safe checklist first.",
      usedFor: "Automating multi-step repetitive setups.",
      steps: [
        "1. Click 'Extra Tools' -> Enable 'Plain-English AI Helper'.",
        "2. Type what you want in 'AI Director' -> click 'Generate Edit Plan'.",
        "3. Read the checklist -> click 'Execute Plan'!"
      ],
      action: { label: "Open Extra Tools List", clickId: "modulesBtn" }
    },
    {
      group: "modules",
      badge: "Module 6",
      title: "Invent New Effects From Words (Prompt-to-Effect) — Extra Tools",
      likeIm4: "Imagine describing a brand-new visual filter, fire explosion, or sticker in English, and the computer invents it for you offline on your own PC!",
      usedFor: "Mode A: Build real custom .wasm filters. Mode B: Fire/smoke/lightning overlays on black. Mode C: See-through transparent sticker PNGs.",
      steps: [
        "1. Click 'Extra Tools' -> Enable 'Invent New Effects From Words'.",
        "2. Open 'Prompt-to-Effect' tab -> type e.g. 'Neon VHS scanline warm glow' -> click 'Generate, Compile & Verify'.",
        "3. Click 'Apply to Selected Layer' or 'Save to My Custom Plugins'!"
      ],
      action: { label: "Open Extra Tools List", clickId: "modulesBtn" }
    },
    {
      group: "modules",
      badge: "Module 8",
      title: "Link-to-Template Studio (Reverse-Engineer Any Edit) — Extra Tools",
      likeIm4: "Paste a cool video link to copy its timing, colors, and layout into empty slots for YOUR own clips!",
      usedFor: "Turning viral Reels, Shorts, or local clips into reusable .ecproj/.ecpack templates with zero copyrighted footage kept.",
      steps: [
        "1. Click 'Extra Tools' -> Enable 'Link-to-Template Studio'.",
        "2. Open 'Link -> Template' tab -> paste a YouTube/IG/TikTok/Pinterest link (or local clip) -> click 'Analyze Link -> Blueprint'.",
        "3. Tweak slot layouts, text, transitions & sounds -> click 'Build Directly in EffectCraft' or 'Export .ecproj Template'!"
      ],
      action: { label: "Open Extra Tools List", clickId: "modulesBtn" }
    },

    // === 5. SCARY EDITOR WORDS TRANSLATED LIKE A CAVEMAN ===
    {
      group: "words",
      badge: "Dictionary",
      title: "Scary Word: 'Comp' (Composition) & 'Layers'",
      likeIm4: "A 'Comp' is your TV screen / movie project box. 'Layers' are clear plastic sheets stacked on top of each other like pancakes — the top pancake covers the ones underneath!",
      usedFor: "Understanding why text goes in front of or behind your video.",
      steps: [
        "Top layer in EffectCraft timeline = front of screen.",
        "Bottom layer = background.",
        "Drag a layer up or down in EffectCraft to put it in front or behind!"
      ]
    },
    {
      group: "words",
      badge: "Dictionary",
      title: "Scary Word: 'Playhead' / 'CTI'",
      likeIm4: "That tall blue vertical needle sliding across your timeline! Wherever that blue stick stands right now is the exact moment animations or transitions will drop.",
      usedFor: "Choosing WHERE a transition cut, title popup, or sound effect lands.",
      steps: [
        "1. Drag the blue time needle in EffectCraft to the cut/moment you want.",
        "2. THEN click 'Put On My Video' or 'Drop Sound'."
      ]
    },
    {
      group: "words",
      badge: "Dictionary",
      title: "Scary Word: 'Keyframe'",
      likeIm4: "Tiny diamond dots on the timeline that say: 'At second 1 be SMALL, at second 2 be BIG.' The computer draws all the in-between frames automatically!",
      usedFor: "Making text, cameras, or glows change over time.",
      steps: [
        "Good news: Our presets & Beats & Speed cards create and smooth these dots for you automatically!"
      ]
    },
    {
      group: "words",
      badge: "Dictionary",
      title: "Scary Word: 'Alpha / Matte / Cutout / Feather / Defringe'",
      likeIm4: "'Alpha' just means INVISIBLE/SEE-THROUGH background! 'Feather' means soft blurry edges (like a cotton ball). 'Defringe' erases ugly leftover green/white lines around cut-out people.",
      usedFor: "Putting people or glowing stickers cleanly over another video without an ugly box around them.",
      steps: [
        "1. Cut out someone with 'Camera & Cutout' tab.",
        "2. If edges have a bright halo, apply 'MobileSAM Matte Choker & De-Fringe'!"
      ]
    },
    {
      group: "words",
      badge: "Dictionary",
      title: "Scary Word: '3D LUT / Exposure / Halation / Bokeh / Waveform'",
      likeIm4: "'LUT' = instant movie color paint! 'Exposure' = how bright or dark. 'Halation' = warm red glow around bright lamps like real 35mm film. 'Bokeh' = soft blurry circle lights behind someone. 'Waveform / Vectorscope' = Pro meters showing if highlights are too blinding-white or skin color looks weird.",
      usedFor: "Making ordinary camera footage look expensive like a cinema film.",
      steps: [
        "Try 'Pro 3D Film LUT Print' or 'Cinema Lens Bokeh' in 'Cinematography' category!"
      ]
    },
    {
      group: "words",
      badge: "Dictionary",
      title: "Scary Word: '.wasm' & 'Unmult / Screen Blend'",
      likeIm4: "'.wasm' = ultra-fast mini visual filter built right into EffectCraft (zero internet needed). 'Screen Blend / Unmult' = magic trick that makes pure black backgrounds disappear so ONLY bright fire, lightning, or sparks stay visible!",
      usedFor: "Putting explosions, sparkles, or glowing laser bursts over your clip without covering your video in black.",
      steps: [
        "Whenever you have black-background fire/sparks, set Layer Blend Mode to 'Screen' or 'Add' — black vanishes instantly!"
      ]
    }
  ];

  // Friendly jargon cleaner used for BOTH Visual Browser & Kid-Friendly summaries
  window.cleanTechJargonForKid = function (rawText) {
    let s = String(rawText || "");
    if (!s) return "";
    const swaps = [
      [/ecfx\.[a-z0-9-]+/gi, "our fast visual magic"],
      [/MobileSAM/gi, "AI Magic Scissors"],
      [/AssemblyScript|\.wasm/gi, "built-in speed filter"],
      [/\bat\s+CTI\b|\bCTI\b|playhead/gi, "at the blue timeline stick"],
      [/active comp(?:osition)?|\bcomp\b/gi, "your video"],
      [/\bpre-?comp(?:ose|ed|ing)?\b/gi, "grouped folder layer"],
      [/\bkeyframes?\b/gi, "animation dots"],
      [/alpha\s*matte|matte\s*mask|\bmatte\b/gi, "cutout shape"],
      [/\balpha\s*channel|\balpha\b/gi, "see-through background"],
      [/\bfeathered?\b/gi, "soft-edged"],
      [/\bdespill|spill\s*suppress\w*\b/gi, "green-edge cleaner"],
      [/\bde-?fringe\b/gi, "edge halo eraser"],
      [/\blight-?wrap\b/gi, "soft edge light glow"],
      [/\bunmult\b/gi, "hide-black-background"],
      [/tetrahedral\s*3d\s*lut|\b3d\s*lut\b|\blut\b/gi, "cinema color paint"],
      [/\bbokeh\b/gi, "dreamy blurry background circles"],
      [/\bhalation\b/gi, "warm red film glow around bright lights"],
      [/\bchromatic\s*(?:aberration|dispersion|split)\b|\bchroma\b/gi, "3D rainbow color edge split"],
      [/\bz-?(?:space|parallax|depth)\b/gi, "3D front-to-back depth"],
      [/\bnull(?:\s*rig|\s*controller)?\b/gi, "invisible control handle"],
      [/\bvoronoi\b/gi, "cracked glass shapes"],
      [/\btrim[- ]?path\b/gi, "animated drawing line"],
      [/\badjustment\s*layer\b/gi, "whole-screen filter sheet"],
      [/\bretime\b/gi, "change speed/length"],
      [/\brender\b/gi, "draw"],
      [/\bbezier\b/gi, "smooth curved"],
      [/\bbloom\b/gi, "soft light glow"],
      [/\binverse\s*kinematics\b|\bIK\b/gi, "auto-bending arm/leg joint"]
    ];
    for (const [re, rep] of swaps) {
      s = s.replace(re, rep);
    }
    return s;
  };

  window.explainPresetLikeKid = function (item) {
    if (!item) return { summary: "Pick any box on the left!", usedFor: "-", howTo: "-", tip: "-" };
    const id = String(item.id || "");
    const cat = String(item.category || "");
    const schema = Array.isArray(item.schema) ? item.schema : [];
    const hasMedia = schema.some((f) => f.type === "media");
    const hasText = schema.some((f) => f.type === "text");
    const g = item.guide || {};

    // Hand-written crystal-clear explanations for key flagship or tricky presets
    const special = {
      tpl_carousel_3d_ring: {
        summary: "Creates a big floating 3D circle of photos spinning smoothly like a merry-go-round!",
        usedFor: "Showing off 4 to 8 cool photos, album covers, or travel memories with a floating 3D camera.",
        tip: "To put YOUR photos on the wheel: go to 'Photos & Video' tab, load a folder or pin photos, then fill Slots A / B / C!"
      },
      tpl_carousel_3d_vertical: {
        summary: "Stacks photos into a spinning up-and-down 3D Ferris Wheel that flips each card right past the camera!",
        usedFor: "Vertical TikTok/Reels photo showcases and outfit/portfolio reels.",
        tip: "Click 'Fill All Template Slots from Moodboard' right above 'Put On My Video' to drop all your images in 1 click!"
      },
      mot_auto_z_parallax: {
        summary: "Pushes your selected photos/words front-to-back in 3D space WITHOUT shrinking how big they look! Add a moving camera and everything separates in cool 3D!",
        usedFor: "Making flat 2D posters, collages, or layered photos suddenly move with real 3D depth.",
        tip: "Select 3+ layers first (hold Shift in EffectCraft timeline), then click Put On My Video!"
      },
      mot_ik_2bone: {
        summary: "Hooks 2 arm or leg pieces together with an invisible handle — move the hand target and the elbow bends all by itself!",
        usedFor: "2D cartoon arms, legs, or mechanical robot arms.",
        tip: "Select Upper limb layer FIRST, then Lower limb layer SECOND, then click Put On My Video."
      },
      mot_theme_master: {
        summary: "Drops ONE master color control layer! Change 1 color there and ALL connected shapes/text change together!",
        usedFor: "Re-coloring a multi-layer template in 2 seconds.",
        tip: "Pick your Primary + Accent colors before applying, or tweak the Theme Master Null afterwards."
      },
      mot_physics_baker: {
        summary: "Drops words or stickers with real bouncing gravity (boing! boing!) or swings them like a playground swing!",
        usedFor: "Playful logo drops, falling badges, or swinging signs.",
        tip: "Tweak 'Bounciness' higher for super bouncy rubber balls, or lower for heavy metal drops."
      },
      roto_matte_defringe: {
        summary: "Cleans up fuzzy or bright outlines around a cut-out person so they blend naturally into a new background.",
        usedFor: "Right after cutting out a person in 'Camera & Cutout' when edges still have a thin white/green halo.",
        tip: "Dial 'Choke' up slightly (1-3 px) to shave off stubborn edge lines."
      },
      roto_spill_lightwrap: {
        summary: "Removes ugly green-screen color bounce AND wraps warm background light gently around your subject's shoulders!",
        usedFor: "Green/blue screen clips or cut-out subjects placed in bright scenes.",
        tip: "Pick the color of the new background as 'Wrap Color' so your person looks truly standing inside that scene!"
      },
      cine_lut_3d_film_print: {
        summary: "Paints your video with real Hollywood movie film colors (Kodak, CineStill, Portra, Noir) while keeping faces natural!",
        usedFor: "Making flat phone footage instantly look rich and theatrical.",
        tip: "Keep 'Skin Protect %' above 50% so people's faces stay healthy and warm instead of turning orange or gray."
      },
      vfx_burning_paper_edge: {
        summary: "Burns the screen away with glowing fiery orange embers and dark charred ash edges!",
        usedFor: "Cool paper transitions or dramatic documentary reveals.",
        tip: "Move the Burn Progress dot from 0% to 100% — or try 'Transitions -> Burning Paper Ember Cut' which animates automatically!"
      },
      cine_aces_linear_master: {
        summary: "Paints bright sunny scenes in Hollywood ACES movie light so bright skies & faces stay smooth instead of glaring harsh white!",
        usedFor: "Making camera or phone clips immediately look theatrical before adding film grain or glows.",
        tip: "Keep Input Profile on 'Rec709' for normal videos, or choose 'Log-C/S-Log3' if your camera shot gray flat footage."
      },
      cine_imax_65mm_nolan: {
        summary: "Adds giant 65mm IMAX theater film texture, tiny dye grain & subtle lens warmth just like big Hollywood epics!",
        usedFor: "Blockbuster intros, moody portraits, and cinematic storytelling.",
        tip: "Slightly bump 'Optical MTF Softness' up to soften ugly harsh digital sharpening."
      },
      roto_ibk_keyer_pro: {
        summary: "Erases green or blue screens WITHOUT chopping off wispy hair, glasses, or blurry hands!",
        usedFor: "Green-screen and blue-screen shots where basic keyers leave chunky edges.",
        tip: "Turn ON 'Add EdgeExtend Halo Fix' to automatically erase green rim lines around shoulders!"
      },
      roto_edge_extend_pro: {
        summary: "Stretches clean jacket/hair color outward onto semi-transparent borders so cut-out people never have dark or green rings around them!",
        usedFor: "Clean VFX cutouts right after keying or AI Subject Cutout.",
        tip: "Keep 'Preserve Core %' above 80% so faces and eyes stay razor sharp."
      },
      mot_match_cut_align: {
        summary: "Lays a 40% see-through tracing ghost of Clip A + center crosshair bullseye on your timeline so you can line up Clip B dead-center!",
        usedFor: "Fast Nike-style match cuts between shoes, eyes, faces, or bottles.",
        tip: "Once Clip B is lined up on top of the bullseye, tick 'Remove Ghost Guide Layers' and click Apply to clean up!"
      },
      vfx_sling_portal_ring: {
        summary: "Draws a spinning fiery orange Doctor-Strange spark portal shooting bright streaks out from the ring!",
        usedFor: "Action transitions, superhero edits, and magic reveals.",
        tip: "Animate 'Portal Open %' from 0% -> 85% to watch the sparks spin open!"
      },
      vfx_energy_shield_hex: {
        summary: "Puts a glowing hexagonal sci-fi shield dome over screen that ripples outward when a shot hits it!",
        usedFor: "Superhero scenes, tech launches, and gaming shields.",
        tip: "Drag Hit Spot X/Y % to pick where the impact shockwave ripples from!"
      },
      tpl_hero_visor_hud: {
        summary: "Adds an inside-the-helmet glowing sci-fi AR display with rotating rings, target lock reticle & curved visor glass!",
        usedFor: "Gaming POVs, superhero suit shots, and sci-fi tech promos.",
        tip: "Leave 'Visor Glass Curve' at 18+ so the HUD text bends softly around helmet glass edges!"
      },
      tpl_nike_kinetic_wall: {
        summary: "Builds a bold sliding wall of repeating sports words behind your clip with electric brand-color isolation!",
        usedFor: "Gym, sneaker, running, and high-energy Nike/Adidas style reels.",
        tip: "Use 'Extra' Match-Cut Ghost right after to slam straight into the next sneaker shot!"
      },
      tpl_brand_product_hero: {
        summary: "Frames any bottle, can, or luxury item with cold refractive water droplets & a sweeping commercial gloss gleam!",
        usedFor: "Coca-Cola style drink shots, perfumes, and hero product ads.",
        tip: "Drop your bottle image into the Media Slot — Auto Sound adds a crisp cap-pop fizz automatically!"
      },
      tpl_snack_crunch_burst: {
        summary: "Bounces your product bag in with cartoon squash-and-stretch on a bright studio burst with floating flavor badges!",
        usedFor: "Snack ads (Lay's style), food reels, and colorful D2C flash offers.",
        tip: "Auto Sound plays a punchy crunch & ding right when the product bounces onto the floor!"
      },
      tpl_apple_studio_stage: {
        summary: "Rests your phone, laptop, or app screen on a spotless Apple keynote studio floor with soft ground shadow & silky glide!",
        usedFor: "Tech launches, SaaS showcase ads, and luxury minimalist product reveals.",
        tip: "Switch Stage Lighting between Bright Cyclorama White and Obsidian Titanium Dark in 1 click!"
      },
      trn_grid_tile_flip: {
        summary: "Breaks your clip into flipping checkerboard tiles to reveal the next shot — with an optional pure green #00FF00 background!",
        usedFor: "Fast montage cuts, music edits, and making reusable green-screen transition clips.",
        tip: "Pick 'Green Screen #00FF00' under Bg Output to export it for CapCut or Premiere too!"
      },
      trn_graph_zoom_curve: {
        summary: "Punches smoothly into your cut with pro fast-slow zoom curves and zero black edges!",
        usedFor: "Viral reels, car edits, travel transitions, and standalone green-screen zoom overlays.",
        tip: "Want to invent your own speed curve? Open Beats & Speed -> Pro Graph Editor!"
      },
      tpl_grid_builder_wall: {
        summary: "Draws a neat photo wall (2x2 up to 6x6!) filled automatically with your images or starter shots.",
        usedFor: "Moodboards, agency portfolios, documentary recaps, and multi-clip intros.",
        tip: "Run 'Grid Motion Camera & Wave Animator' right after to fly the camera right into Tile #1!"
      },
      mot_shape_morph_vector: {
        summary: "Magically melts one vector shape (like a Circle) smoothly into another shape (like a Star or Heart)!",
        usedFor: "Clean logo stings, icon reveals, and gooey Apple-style motion graphics.",
        tip: "Turn up Liquid Gooey % for a glossy melted liquid rim along the morph edge!"
      },
      roto_isolate_to_greenscreen: {
        summary: "Drops your cut-out person or logo onto a pure bright #00FF00 green background!",
        usedFor: "Making clean green-screen stickers, memes, and reusable cutouts for any video app.",
        tip: "If your subject wears green clothes, switch Bg Color to blue (#0000FF)!"
      },
      mot_silence_remover_cut: {
        summary: "Finds boring quiet pauses where nobody talks and marks/trims dead air without AI downloads!",
        usedFor: "Faster talking-head videos, podcasts, YouTube shorts, and tutorials.",
        tip: "Use the red live waveform inside Beats & Speed -> Silence Remover to preview every cut first!"
      },
      tpl_carousel_liquid_glass_deck: {
        summary: "Stacks glossy 3D tilted glass cards sliding smoothly across the screen with optional clear background!",
        usedFor: "Luxury product decks, app screens, portfolio reels, and transparent overlay intros.",
        tip: "Turn ON Transparent Background to save it with see-through alpha!"
      },
      tpl_info_pie_donut: {
        summary: "Builds an animated Pie or Donut chart with legend and center KPI straight from simple Label:Value text!",
        usedFor: "Revenue splits, traffic sources, audience surveys, and business explainers.",
        tip: "Open the Infographics tab to mix 12 charts x 8 themes x 8 animations = 768 combos!"
      },
      tpl_info_line_area_graph: {
        summary: "Draws a smooth rising growth curve with glowing milestone dots and soft area fill!",
        usedFor: "Subscriber milestones, stock growth, retention charts, and YouTube finance videos.",
        tip: "Pair 'Warm Paper' theme with 'Draw Trim' animation for a clean Vox editorial look!"
      },
      tpl_info_world_map_pins: {
        summary: "Drops pulsing pins and flying curved arcs across a minimalist world map!",
        usedFor: "Travel vlogs, global company expansion, flight routes, and documentary geopolitics.",
        tip: "Type cities like NYC|LONDON|DUBAI|TOKYO separated by | bars!"
      },
      trn_graph_greenscreen_wipe: {
        summary: "Renders a custom speed-graph transition wipe over transparent alpha or pure #00FF00 green screen!",
        usedFor: "Saving reusable custom graph transitions you can drop into any editor (CapCut, Premiere, Resolve).",
        tip: "Open Beats & Speed -> Pro Graph Editor to copy/paste 20+ curves or launch this in 1 click!"
      },
      link_to_template_guide: {
        summary: "Paste a cool video link to copy its timing, colors, and layout into empty slots for your own clips!",
        usedFor: "Learning pacing from viral Reels/Shorts without stealing copyrighted video or music.",
        tip: "Turn ON 'Link-to-Template Studio' inside Extra Tools — original reference footage is deleted automatically!"
      }
    };

    const custom = special[id];
    const cleanSummary = custom
      ? custom.summary
      : window.cleanTechJargonForKid(g.summary || item.desc || item.name);

    let usedFor = custom ? custom.usedFor : "";
    if (!usedFor) {
      if (cat === "Templates") usedFor = "Builds a ready-made animated graphic or multi-layer scene — zero drawing needed!";
      else if (cat === "Creator Styles") usedFor = "Gives your video the exact vibe, color, and motion energy of famous YouTubers & Reels creators.";
      else if (cat === "Typography") usedFor = "Drops punchy animated words onto your screen — great for hooks, titles, and storytelling.";
      else if (cat === "Motion & Rig") usedFor = "Makes still text or pictures slide, bounce, shake, or behave in 3D.";
      else if (cat === "Cinematography") usedFor = "Makes camera footage look cinematic with rich film color, soft lens glow, or vintage film charm.";
      else if (cat === "Trending & VFX") usedFor = "Adds eye-catching visual magic: sparks, lasers, glitches, paper tears, or distortions.";
      else if (cat === "Transitions") usedFor = "Connects clip A to clip B right where your blue time needle sits with a smooth animated jump!";
      else usedFor = window.cleanTechJargonForKid(g.layersInfo || item.desc || "Enhances your video clip cleanly.");
    }

    let steps = [];
    if (cat === "Transitions") {
      steps = [
        "1. Put the blue time needle inside EffectCraft right at the split/cut between clips.",
        "2. Select your video clip.",
        "3. Click the big blue 'Put On My Video' button!"
      ];
    } else if (hasMedia) {
      steps = [
        "1. Want your OWN photos/videos? Click 'Photos & Video' tab -> Pin pics -> or use Slots below.",
        "2. Type your own words (if shown) and pick your colors below.",
        "3. Click 'Put On My Video'!"
      ];
    } else if (hasText && cat === "Templates") {
      steps = [
        "1. Type your own headline words in the boxes below.",
        "2. Pick your favorite color (or turn on 'Colors & Font' Brand Kit!).",
        "3. Click 'Put On My Video' — works even on an empty project!"
      ];
    } else {
      steps = [
        "1. Click your video clip or text layer inside EffectCraft (leave blank if adding a brand new title/overlay).",
        "2. Play with the easy sliders below if you want (optional!).",
        "3. Click 'Put On My Video' (or 'Sneak Peek' to test safely first)!"
      ];
    }

    const tipText = custom
      ? custom.tip
      : (hasMedia
          ? "Shortcut: Click 'Fill All Template Slots from Moodboard' below the sliders to drop multiple photos in 1 click!"
          : window.cleanTechJargonForKid(g.proTip || "If you don't like how it looks, click 'Undo (Oops!)' at the top right — zero risk!"));

    return {
      summary: cleanSummary,
      usedFor,
      howTo: steps.join(" "),
      tip: tipText
    };
  };
})();
