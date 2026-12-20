# Scratch Script 2（.ss2）

## LLM への依頼と出力規則

Scratch 3 のプログラムを編集する。完成したテキストは先頭を `ss2` にし、UTF-8 の .ss2 ファイルで返す。既存作品では指示された処理だけを書き換え、素材参照、変数 ID、既存のブロック ID、リスト、コメント情報を保つ。新規ブロックの ID は省略する。プログラム中に Markdown の囲みや説明文を混ぜない。

Studio で元の .sb3 を開き、.ss2 とこのガイドを LLM に渡す。編集後のテキストを同じ画面に貼り付け、.sb3 を保存する。画像と音声の実データは元作品にある。別の画面で再開するときは元の .sb3 を先に開く。「保存時に自動整列」はスクリプトの座標を再計算する。元の配置を保つにはオフにする。

## 基本構文

```text
ss2
sprite "Player" {
  vars {"score":0,"ready":"false"}
  lists {"history":[]}
  script {
    flag()
    set("ready","true")
    repeat(10) {
      if($ready == "true" && key("space")) {
        inc("score",2)
        push("history",$score)
      } else {
        move(rand(1,5))
      }
      wait(0.1)
    }
    say(join("得点 ",$score))
  }
}
```

- 命令は `名前(値,値)`。引数名は書かない。`go(10,-20)` は x、y の順。引数なしでも `flag()` と書く。命令は改行か空白で区切り、括弧・波括弧は半角にする。`#` と `//` は行コメント。テキストの行コメントは形式変換時に省略される。
- `script { … }` で独立したスタック。帽子ブロックは先頭。`repeat(回数) { … }`、`forever() { … }`、`until(条件) { … }`、`if(条件) { … } else { … }`。else は任意。座標は `script at [48,48] { … }`。単独の試作では sprite を省略できる。
- `$score` は変数の値。空白を含む名前は `var("合計 点")`。代入先は `set("score",0)` のように名前を渡す。リストは `item("history",1)` のように名前が先、添字は 1 始まり。リスト全体の値は `list("history")`。
- 式は優先順位の高い順に `!`、`* / %`、`+ -`、`< > ==`、`&&`、`||`。同じ優先順位は左結合。`($score+2)*3` のように括弧でまとめられる。負の数は `-3`、式の符号反転は `0-$score`。不等は `!($score==1)`、以上は `!($score<1)`。文字列結合には `join` を使う。
- **真偽入力** には比較式や `key("space")` のような六角形ブロックを置く。変数を直接 `if($ready)` に入れるとエラー。文字列のフラグは `if($ready=="true")`、数値のフラグは `if($ready==1)`。`until`、`waitUntil`、`!`、`&&`、`||`、カスタム真偽引数も同じ。
- 固定選択肢は保存値の文字列で書く。例は `rotation("left-right")`、`goTo("_mouse_")`。色は `color("#7651ee")`。音、背景、コスチューム、スプライトは作品内の実名を使う。各命令の引数の個数・順序は末尾の一覧に従う。

## カスタムブロック

```text
ss2
script {
  flag()
  call("歩く",20,key("space"))
}
script {
  def("歩く %s %b",["距離","速く"],true)
  if(boolArg("速く")) {
    move(arg("距離")*2)
  } else {
    move(arg("距離"))
  }
}
```

定義は `def("名前 %s %b",["値","条件"],true)`。%s は数値・文字列、%b は真偽。引数名を順番に並べる。第3引数 true は画面の再描画を省略、既定は false。第4引数は保存用 ID の配列で省略可。引数なしなら `def("初期化")`。定義の直後に本体を並べる。`call("初期化")` や `call("歩く",10,$score>0)` は同じスプライトの定義を参照する。名前が衝突する場合は %s・%b を含む完全な名前を使う。引数は `arg("値")`、`boolArg("条件")` で読む。

## 既存作品の編集

- 既存の `def` に第5引数があるときは、原型・引数ブロックの保存 ID 配列を維持する。新規定義では第4・第5引数を省く。`call` の個数・順序を合わせ、`arg` は %s、`boolArg` は %b の名前を使う。
- 先頭の任意の `project {"extensions":["pen"]}` は作品設定。既知の拡張は新規命令から自動追加され、meta.semver の既定値は "3.0.0"。`stage "Stage" { … }` を使う場合は sprite より先に置く。ステージ内の変数・リストは全体で共有。
- `settings` は既定値への上書き、`state` はターゲットの完全な保存情報。どちらも JSON。vars や lists と併用するときは settings を先に書き、同じ変数表を二重に宣言しない。保存形式は `"variables":{"id":["名前",0]}`、`"lists":{"id":["名前",[]]}`。同名の変数はローカル優先。`var("名前","id")` で明示できる。メッセージはステージの `settings {"broadcasts":{"m":"開始"}}` に宣言し、`send("開始")`、`receive("開始")` を使う。
- `@"id"` はブロック ID、`menu("選択値","id")` はメニュー。`field("名前","id")` はフィールド。`withShadow(式,literal(4,"10"))` は見えている式と取り外した後の既定値。`shadow(値)` は影だけ、`connected(値)` は影なし。`null` は空欄。
- インポート時には保存情報のため、SS1 の名前付き形式 `motion_movesteps(STEPS=10)`、`meta`、`orphan` も出現する。これらは既存部分を保ち、新規命令には短縮形を使う。`move(STEPS=10)` のように短縮名と名前付き引数を混ぜない。

## 命令一覧

括弧内は位置と意味を示す。実際には値だけを書く。①②は引数の順番。`?` は真偽、`=` は値、`開始` はスクリプト先頭のイベントを示す。これらの記号はコードには書かない。選択肢は代表例を含む。動的な選択肢は作品や接続機器によって変わる。

- **動き** `dx(dx)` `dy(dy)` `direction()`= `glide(secs,x,y)` `glideTo(secs,to)`②`"_random_","_mouse_"` `goTo(to)`①`"_random_","_mouse_"` `go(x,y)` `bounce()` `move(steps)` `point(direction)` `face(towards)`①`"_mouse_"` `rotation(style)`①`"left-right","don't rotate","all around"` `setX(x)` `setY(y)` `left(degrees)` `right(degrees)` `x()`= `y()`=
- **見た目** `backdropInfo(number_name)`=①`"number","name"` `addEffect(effect,change)`①`"COLOR","FISHEYE","WHIRL","PIXELATE","MOSAIC","BRIGHTNESS","GHOST"` `grow(change)` `clearEffects()` `costumeInfo(number_name)`=①`"number","name"` `shiftLayer(forward_backward,num)`①`"forward","backward"` `layer(front_back)`①`"front","back"` `hide()` `nextBackdrop()` `nextCostume()` `say(message)` `sayFor(message,secs)` `effect(effect,value)`①`"COLOR","FISHEYE","WHIRL","PIXELATE","MOSAIC","BRIGHTNESS","GHOST"` `setSize(size)` `show()` `size()`= `backdrop(backdrop)`①`"next backdrop","previous backdrop","random backdrop","背景1"` `backdropWait(backdrop)`ステージ用①`"next backdrop","previous backdrop","random backdrop","背景1"` `costume(costume)` `think(message)` `thinkFor(message,secs)`
- **音** `addSoundFx(effect,value)`①`"PITCH","PAN"` `addVolume(volume)` `clearSoundFx()` `play(sound_menu)` `playWait(sound_menu)` `soundFx(effect,value)`①`"PITCH","PAN"` `setVolume(volume)` `silence()` `volume()`=
- **イベント** `send(broadcast_input)` `sendWait(broadcast_input)` `onBackdrop(backdrop)`開始 `receive(broadcast_option)`開始 `flag()`開始 `onGreater(sensor,threshold)`開始①`"LOUDNESS","TIMER"` `onKey(key)`開始①`"space","up arrow","down arrow","right arrow","left arrow","enter","any",a–z,0–9` `stageClick()`開始ステージ用 `click()`開始
- **制御** `clone(clone_option)`①`"_myself_"` `deleteClone()` `forever() {…}` `if(condition) {…}` `ifElse(condition) {…} else {…}` `repeat(times) {…}` `until(condition) {…}` `onClone()`開始 `stop(stop_option)`①`"all","this script","other scripts in sprite"` `wait(duration)` `waitUntil(condition)`
- **調べる** `answer()`= `ask(question)` `colorsTouch(color,color2)`? `date(unit)`=①`"YEAR","MONTH","DATE","DAYOFWEEK","HOUR","MINUTE","SECOND"` `days()`= `distance(object)`=①`"_mouse_"` `key(key)`?①`"space","up arrow","down arrow","right arrow","left arrow","enter","any",a–z,0–9` `loudness()`= `mouseDown()`? `mx()`= `my()`= `of(property,object)`=①`"backdrop #","backdrop name","volume","x position","y position","direction","costume #","costume name","size"`②`"_stage_"` `online()`? `resetTimer()` `drag(drag_mode)`①`"draggable","not draggable"` `timer()`= `touchColor(color)`? `touch(object)`?①`"_mouse_","_edge_"` `user()`=
- **演算** `add(num1,num2)`= `and(operand1,operand2)`? `contains(string1,string2)`? `div(num1,num2)`= `eq(operand1,operand2)`? `gt(operand1,operand2)`? `join(string1,string2)`= `len(string)`= `letter(index,text)`= `lt(operand1,operand2)`? `math(operator,num)`=①`"abs","floor","ceiling","sqrt","sin","cos","tan","asin","acos","atan","ln","log","e ^","10 ^"` `mod(num1,num2)`= `mul(num1,num2)`= `not(operand)`? `or(operand1,operand2)`? `rand(from,to)`= `round(num)`= `sub(num1,num2)`=
- **変数** `inc(variable,value)` `hideVar(variable)` `set(variable,value)` `showVar(variable)`
- **リスト** `push(list,item)` `clear(list)` `del(list,index)` `hideList(list)` `insert(list,index,item)` `index(list,item)`= `item(list,index)`= `count(list)`= `has(list,item)`? `put(list,index,item)` `showList(list)`
- **カスタムブロック** `boolArg(name)`? `arg(name)`=
- **顔検出** `faceSensingFaceIsDetected()`? `faceSensingFaceSize()`= `faceSensingFaceTilt()`= `faceSensingGoToPart(part)`①`"0","1","2","3","4","5","6","7"` `faceSensingPointInFaceTiltDirection()` `faceSensingSetSizeToFaceSize()` `faceSensingWhenFaceDetected()`開始 `faceSensingWhenSpriteTouchesPart(part)`開始①`"0","1","2","3","4","5","6","7"` `faceSensingWhenTilted(direction)`開始①`"left","right"`
- **ビデオモーションセンサー** `videoSensingSetVideoTransparency(transparency)` `videoSensingVideoOn(subject,attribute)`=①`"this sprite","Stage"`②`"motion","direction"` `videoSensingVideoToggle(video_state)`①`"off","on","on-flipped"` `videoSensingWhenMotionGreaterThan(reference)`開始
- **音声合成** `text2speechSetLanguage(language)` `text2speechSetVoice(voice)`①`"ALTO","TENOR","SQUEAK","GIANT","KITTEN"` `text2speechSpeakAndWait(words)`
- **翻訳** `translateGetTranslate(words,language)`= `translateGetViewerLanguage()`=
- **ペン** `addInk(color_param,value)`①`"color","saturation","brightness","transparency"` `addWidth(size)` `erase()` `down()` `up()` `ink(color_param,value)`①`"color","saturation","brightness","transparency"` `color(color)` `width(size)` `stamp()`
- **音楽** `musicChangeTempo(tempo)` `musicGetTempo()`= `musicPlayDrumForBeats(drum,beats)` `musicPlayNoteForBeats(note,beats)` `musicRestForBeats(beats)` `musicSetInstrument(instrument)` `musicSetTempo(tempo)`
- **boost** `boostGetMotorPosition(motor_reporter_id)`=①`"A","B","C","D"` `boostGetTiltAngle(tilt_direction)`=①`"up","down","left","right"` `boostMotorOff(motor_id)`①`"A","B","C","D","AB","ABCD"` `boostMotorOn(motor_id)`①`"A","B","C","D","AB","ABCD"` `boostMotorOnFor(motor_id,duration)`①`"A","B","C","D","AB","ABCD"` `boostMotorOnForRotation(motor_id,rotation)`①`"A","B","C","D","AB","ABCD"` `boostSeeingColor(color)`?①`"red","blue","green","yellow","white","black","any"` `boostSetLightHue(hue)` `boostSetMotorDirection(motor_id,motor_direction)`①`"A","B","C","D","AB","ABCD"`②`"this way","that way","reverse"` `boostSetMotorPower(motor_id,power)`①`"A","B","C","D","AB","ABCD"` `boostWhenColor(color)`開始①`"red","blue","green","yellow","white","black","any"` `boostWhenTilted(tilt_direction_any)`開始①`"up","down","left","right","any"`
- **ev3** `ev3Beep(note,time)` `ev3ButtonPressed(port)`?①`"0","1","2","3"` `ev3GetBrightness()`= `ev3GetDistance()`= `ev3GetMotorPosition(port)`=①`"0","1","2","3"` `ev3MotorSetPower(port,power)`①`"0","1","2","3"` `ev3MotorTurnClockwise(port,time)`①`"0","1","2","3"` `ev3MotorTurnCounterClockwise(port,time)`①`"0","1","2","3"` `ev3WhenBrightnessLessThan(distance)`開始 `ev3WhenButtonPressed(port)`開始①`"0","1","2","3"` `ev3WhenDistanceLessThan(distance)`開始
- **gdxfor** `gdxforGetAcceleration(direction)`=①`"x","y","z"` `gdxforGetForce()`= `gdxforGetSpinSpeed(direction)`=①`"x","y","z"` `gdxforGetTilt(tilt)`=①`"front","back","left","right"` `gdxforIsFreeFalling()`? `gdxforIsTilted(tilt)`?①`"front","back","left","right","any"` `gdxforWhenForcePushedOrPulled(push_pull)`開始①`"pushed","pulled"` `gdxforWhenGesture(gesture)`開始①`"shaken","started falling","turned face up","turned face down"` `gdxforWhenTilted(tilt)`開始①`"front","back","left","right","any"`
- **makeymakey** `makeymakeyWhenCodePressed(sequence)`開始 `makeymakeyWhenMakeyKeyPressed(key)`開始①`"SPACE","UP","DOWN","RIGHT","LEFT","w","a","s","d","f","g"`
- **microbit** `microbitDisplayClear()` `microbitDisplaySymbol(matrix)` `microbitDisplayText(text)` `microbitGetTiltAngle(direction)`=①`"front","back","left","right"` `microbitIsButtonPressed(btn)`? `microbitIsTilted(direction)`?①`"front","back","left","right","any"` `microbitWhenButtonPressed(btn)`開始 `microbitWhenGesture(gesture)`開始 `microbitWhenPinConnected(pin)`開始①`"0","1","2"` `microbitWhenTilted(direction)`開始①`"front","back","left","right","any"`
- **wedo** `wedo2GetDistance()`= `wedo2GetTiltAngle(tilt_direction)`=①`"up","down","left","right"` `wedo2IsTilted(tilt_direction_any)`?①`"up","down","left","right","any"` `wedo2MotorOff(motor_id)`①`"motor","motor A","motor B","all motors"` `wedo2MotorOn(motor_id)`①`"motor","motor A","motor B","all motors"` `wedo2MotorOnFor(motor_id,duration)`①`"motor","motor A","motor B","all motors"` `wedo2SetLightHue(hue)` `wedo2SetMotorDirection(motor_id,motor_direction)`①`"motor","motor A","motor B","all motors"`②`"this way","that way","reverse"` `wedo2StartMotorPower(motor_id,power)`①`"motor","motor A","motor B","all motors"` `wedo2WhenDistance(op,reference)`開始 `wedo2WhenTilted(tilt_direction_any)`開始①`"up","down","left","right","any"`
