# 午后弹珠 · Afternoon Marbles

Glass marbles on the terrazzo floor of a sunlit classroom. Press on your marble and pull back: an arrow shows the way it will go, and dots show the path of your own marble up to the first marble it touches and a little beyond. Let go to flick it; hold Shift while pulling to fine-tune the direction.

Page: https://shilingliang.com/afternoon-marbles/

The marbles come in twenty-one kinds of about 2000: cat's eyes in seven colourings, clear glass in six tints, glass with bubbles, frosted glass, three pearl-coated balls, a laser-plated ball, dark blue glass with gold flakes, and milky glass with coloured ribbons. Cat's eyes and tinted glass are common; 星空, 镭射 and 奶白旋纹 are rare.

- **随便弹 (free play)**: twenty-one marbles, one of each kind, stand on a chalk drawing; flick any of them. 撒一把 pours a handful of marbles onto the floor, 跺一脚 makes every marble jump, and 摆开看看 lines up one of each kind with its name.
- **出圈 (ring)**: each side puts six marbles into a chalk ring. Take turns shooting from anywhere on the ring line. A marble knocked wholly out of the ring is yours, and knocking out two or more at once earns one more shot. First to seven wins and also takes what is left in the ring.
- **老虎洞 (tiger holes)**: five holes dug in the floor. Get your marble into them in order, one to five; every hole you make lets you shoot again. After the fifth you are the tiger, and a tiger that hits the other marble wins. Before that, hitting the other marble knocks it away and earns one more shot.

Play against a classmate (同桌, 前桌, 班长 or 弹珠王, from shaky to steady hands), or choose 两个人玩 for two people taking turns at one mouse; the board keeps count of the games each has won. Marbles you win or lose against classmates go into a bag that the browser keeps between visits; the bag shows how many of the twenty-one kinds you have collected. Beating a classmate for the first time earns their gift: a different shooter, such as the big 大炮 or the heavy 钢珠.

**Cheats (小动作).** Someone is always watching: the classmate, or the teacher when two people play. When the watcher looks away you can 跺脚 (space bar: every marble hops), 吹气 (hold B with the pointer behind a marble to blow it along), 挪一挪 (Alt-drag your marble a little closer before the shot) or open 天眼 (T: see where every marble of the shot will go, twice a game). The watcher warns before turning back; seen in the act, you lose your next shot, and a stamp can be heard even when nobody looks. Classmates sometimes move their own marble before shooting: press 抓赖皮 (C) to catch them, but a wrong call costs you a shot.

**The view.** Drag the empty floor to turn the view: a sideways drag turns it around the vertical axis and an up-and-down drag tilts it (the first movement picks the axis). Right-drag or Shift-drag slides the floor, the wheel zooms toward the pointer, and a double click makes that spot the centre. The buttons at the top right (keys 1–4) switch between standing, top-down, lying behind your marble, and the whole floor; Q and E turn by 45°.

**Picture.** The 画质 button at the top right switches between 流畅, 标准, 高清 and 超清: the higher two draw more pixels than the screen has and shrink them, which smooths edges (the choice is kept). F, or the 纯享 button, fills the screen with the picture alone; F or Esc brings the panels back.

Run `python3 serve.py` in this folder and open http://localhost:8766. Any static server works, but this one tells the browser to check every file on each load, so that after an edit the page never mixes old and new scripts.

The room's light was baked in Blender and cleaned with OpenImageDenoise; the physics (sliding and rolling, spin, glass-on-glass collisions, holes) is written for this game; the browser draws the glass and the shadows with three.js. Made with Claude (Anthropic).
