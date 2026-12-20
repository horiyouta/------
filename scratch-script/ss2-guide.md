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

### 動き

- `dx(dx)` x座標を ① ずつ変える
- `dy(dy)` y座標を ① ずつ変える
- `direction()` = 向き
- `glide(secs, x, y)` ① 秒でx座標を ② に、y座標を ③ に変える
- `glideTo(secs, to)` ① 秒で ② へ行く ②`"_random_","_mouse_"`
- `goTo(to)` ① へ行く ①`"_random_","_mouse_"`
- `go(x, y)` x座標を ① 、y座標を ② にする
- `bounce()` もし端に着いたら、跳ね返る
- `move(steps)` ① 歩動かす
- `point(direction)` ① 度に向ける
- `face(towards)` ① へ向ける ①`"_mouse_"`
- `rotation(style)` 回転方法を ① にする ①`"left-right","don't rotate","all around"`
- `setX(x)` x座標を ① にする
- `setY(y)` y座標を ① にする
- `left(degrees)` 左に ① 度回す
- `right(degrees)` 右に ① 度回す
- `x()` = x座標
- `y()` = y座標

### 見た目

- `backdropInfo(number_name)` = 背景の ① ①`"number","name"`
- `addEffect(effect, change)` ① の効果を ② ずつ変える ①`"COLOR","FISHEYE","WHIRL","PIXELATE","MOSAIC","BRIGHTNESS","GHOST"`
- `grow(change)` 大きさを ① ずつ変える
- `clearEffects()` 画像効果をなくす
- `costumeInfo(number_name)` = コスチュームの ① ①`"number","name"`
- `shiftLayer(forward_backward, num)` ② 層 ① ①`"forward","backward"`
- `layer(front_back)` ① へ移動する ①`"front","back"`
- `hide()` 隠す
- `nextBackdrop()` 次の背景にする
- `nextCostume()` 次のコスチュームにする
- `say(message)` ① と言う
- `sayFor(message, secs)` ① と ② 秒言う
- `effect(effect, value)` ① の効果を ② にする ①`"COLOR","FISHEYE","WHIRL","PIXELATE","MOSAIC","BRIGHTNESS","GHOST"`
- `setSize(size)` 大きさを ① %にする
- `show()` 表示する
- `size()` = 大きさ
- `backdrop(backdrop)` 背景を ① にする ①`"next backdrop","previous backdrop","random backdrop","背景1"`
- `backdropWait(backdrop)` 背景を ① にして待つ ステージ用 ①`"next backdrop","previous backdrop","random backdrop","背景1"`
- `costume(costume)` コスチュームを ① にする
- `think(message)` ① と考える
- `thinkFor(message, secs)` ① と ② 秒考える

### 音

- `addSoundFx(effect, value)` ① の効果を ② ずつ変える ①`"PITCH","PAN"`
- `addVolume(volume)` 音量を ① ずつ変える
- `clearSoundFx()` 音の効果をなくす
- `play(sound_menu)` ① の音を鳴らす
- `playWait(sound_menu)` 終わるまで ① の音を鳴らす
- `soundFx(effect, value)` ① の効果を ② にする ①`"PITCH","PAN"`
- `setVolume(volume)` 音量を ① %にする
- `silence()` すべての音を止める
- `volume()` = 音量

### イベント

- `send(broadcast_input)` ① を送る
- `sendWait(broadcast_input)` ① を送って待つ
- `onBackdrop(backdrop)` 開始 背景が ① になったとき
- `receive(broadcast_option)` 開始 ① を受け取ったとき
- `flag()` 開始 @greenFlag が押されたとき
- `onGreater(sensor, threshold)` 開始 ① > ② のとき ①`"LOUDNESS","TIMER"`
- `onKey(key)` 開始 ① キーが押されたとき ①`"space","up arrow","down arrow","right arrow","left arrow","enter","any",a–z,0–9`
- `stageClick()` 開始 ステージが押されたとき ステージ用
- `click()` 開始 このスプライトが押されたとき

### 制御

- `clone(clone_option)` ① のクローンを作る ①`"_myself_"`
- `deleteClone()` このクローンを削除する
- `forever() {…}` ずっと
- `if(condition) {…}` もし ① なら
- `ifElse(condition) {…} else {…}` もし ① なら
- `repeat(times) {…}` ① 回繰り返す
- `until(condition) {…}` ① まで繰り返す
- `onClone()` 開始 クローンされたとき
- `stop(stop_option)`  ① ①`"all","this script","other scripts in sprite"`
- `wait(duration)` ① 秒待つ
- `waitUntil(condition)` ① まで待つ

### 調べる

- `answer()` = 答え
- `ask(question)` ① と聞いて待つ
- `colorsTouch(color, color2)` ? ① 色が ② 色に触れた
- `date(unit)` = 現在の ① ①`"YEAR","MONTH","DATE","DAYOFWEEK","HOUR","MINUTE","SECOND"`
- `days()` = 2000年からの日数
- `distance(object)` = ① までの距離 ①`"_mouse_"`
- `key(key)` ? ① キーが押された ①`"space","up arrow","down arrow","right arrow","left arrow","enter","any",a–z,0–9`
- `loudness()` = 音量
- `mouseDown()` ? マウスが押された
- `mx()` = マウスのx座標
- `my()` = マウスのy座標
- `of(property, object)` = ② の ① ①`"backdrop #","backdrop name","volume","x position","y position","direction","costume #","costume name","size"` ②`"_stage_"`
- `online()` ? オンライン
- `resetTimer()` タイマーをリセット
- `drag(drag_mode)` ドラッグ ① ようにする ①`"draggable","not draggable"`
- `timer()` = タイマー
- `touchColor(color)` ? ① 色に触れた
- `touch(object)` ? ① に触れた ①`"_mouse_","_edge_"`
- `user()` = ユーザー名

### 演算

- `add(num1, num2)` = ① + ②
- `and(operand1, operand2)` ? ① かつ ②
- `contains(string1, string2)` ? ① に ② が含まれる
- `div(num1, num2)` = ① / ②
- `eq(operand1, operand2)` ? ① = ②
- `gt(operand1, operand2)` ? ① > ②
- `join(string1, string2)` = ① と ②
- `len(string)` = ① の長さ
- `letter(index, text)` = ② の ① 番目の文字
- `lt(operand1, operand2)` ? ① < ②
- `math(operator, num)` = ② の ① ①`"abs","floor","ceiling","sqrt","sin","cos","tan","asin","acos","atan","ln","log","e ^","10 ^"`
- `mod(num1, num2)` = ① を ② で割った余り
- `mul(num1, num2)` = ① * ②
- `not(operand)` ? ① ではない
- `or(operand1, operand2)` ? ① または ②
- `rand(from, to)` = ① から ② までの乱数
- `round(num)` = ① を四捨五入
- `sub(num1, num2)` = ① - ②

### 変数

- `inc(variable, value)` ① を ② ずつ変える
- `hideVar(variable)` 変数 ① を隠す
- `set(variable, value)` ① を ② にする
- `showVar(variable)` 変数 ① を表示する

### リスト

- `push(list, item)` ② を ① に追加する
- `clear(list)` ①のすべてを削除する
- `del(list, index)` ① の ② 番目を削除する
- `hideList(list)` リスト ① を隠す
- `insert(list, index, item)` ① の ② 番目に ③ を挿入する
- `index(list, item)` = ①中の②の場所
- `item(list, index)` = ① の ② 番目
- `count(list)` = ① の長さ
- `has(list, item)` ? ① に ② が含まれる
- `put(list, index, item)` ① の ② 番目を ③ で置き換える
- `showList(list)` リスト ① を表示する

### カスタムブロック

- `boolArg(name)` ?
- `arg(name)` =

### 顔検出

- `faceSensingFaceIsDetected()` ? 顔が検出された
- `faceSensingFaceSize()` = 顔の大きさ
- `faceSensingFaceTilt()` = 首の傾き
- `faceSensingGoToPart(part)` ①へ行く ①`"0","1","2","3","4","5","6","7"`
- `faceSensingPointInFaceTiltDirection()` 首の向きへ向ける
- `faceSensingSetSizeToFaceSize()` 大きさを顔の大きさにする
- `faceSensingWhenFaceDetected()` 開始 顔が検出されたとき
- `faceSensingWhenSpriteTouchesPart(part)` 開始 このスプライトが①に触れたとき ①`"0","1","2","3","4","5","6","7"`
- `faceSensingWhenTilted(direction)` 開始 首が①に傾いたとき ①`"left","right"`

### ビデオモーションセンサー

- `videoSensingSetVideoTransparency(transparency)` ビデオの透明度を①にする
- `videoSensingVideoOn(subject, attribute)` = ①のビデオの② ①`"this sprite","Stage"` ②`"motion","direction"`
- `videoSensingVideoToggle(video_state)` ビデオを①にする ①`"off","on","on-flipped"`
- `videoSensingWhenMotionGreaterThan(reference)` 開始 ビデオモーション > ①のとき

### 音声合成

- `text2speechSetLanguage(language)` set language to ①
- `text2speechSetVoice(voice)` set voice to ① ①`"ALTO","TENOR","SQUEAK","GIANT","KITTEN"`
- `text2speechSpeakAndWait(words)` speak ①

### 翻訳

- `translateGetTranslate(words, language)` = translate ① to ②
- `translateGetViewerLanguage()` = language

### ペン

- `addInk(color_param, value)` change pen ① by ② ①`"color","saturation","brightness","transparency"`
- `addWidth(size)` change pen size by ①
- `erase()` 全部消す
- `down()` ペンを下ろす
- `up()` ペンを上げる
- `ink(color_param, value)` set pen ① to ② ①`"color","saturation","brightness","transparency"`
- `color(color)` set pen color to ①
- `width(size)` set pen size to ①
- `stamp()` スタンプ

### 音楽

- `musicChangeTempo(tempo)` テンポを①ずつ変える
- `musicGetTempo()` = テンポ
- `musicPlayDrumForBeats(drum, beats)` ①のドラムを②拍鳴らす
- `musicPlayNoteForBeats(note, beats)` ①の音符を②拍鳴らす
- `musicRestForBeats(beats)` ①拍休む
- `musicSetInstrument(instrument)` 楽器を①にする
- `musicSetTempo(tempo)` テンポを①にする

### boost

- `boostGetMotorPosition(motor_reporter_id)` = モーター①の位置 ①`"A","B","C","D"`
- `boostGetTiltAngle(tilt_direction)` = ①方向の傾き ①`"up","down","left","right"`
- `boostMotorOff(motor_id)` モーター①をオフにする ①`"A","B","C","D","AB","ABCD"`
- `boostMotorOn(motor_id)` モーター①をオンにする ①`"A","B","C","D","AB","ABCD"`
- `boostMotorOnFor(motor_id, duration)` モーター①を②秒間オンにする ①`"A","B","C","D","AB","ABCD"`
- `boostMotorOnForRotation(motor_id, rotation)` モーター①を②回転させる ①`"A","B","C","D","AB","ABCD"`
- `boostSeeingColor(color)` ? ① を見ている？ ①`"red","blue","green","yellow","white","black","any"`
- `boostSetLightHue(hue)` ライトの色を①にする
- `boostSetMotorDirection(motor_id, motor_direction)` モーター①の向きを②にする ①`"A","B","C","D","AB","ABCD"` ②`"this way","that way","reverse"`
- `boostSetMotorPower(motor_id, power)` モーター①の速さを②%にする ①`"A","B","C","D","AB","ABCD"`
- `boostWhenColor(color)` 開始 ① を見たとき ①`"red","blue","green","yellow","white","black","any"`
- `boostWhenTilted(tilt_direction_any)` 開始 ①に傾いたとき ①`"up","down","left","right","any"`

### ev3

- `ev3Beep(note, time)` beep note ① for ② secs
- `ev3ButtonPressed(port)` ? ボタン①が押された ①`"0","1","2","3"`
- `ev3GetBrightness()` = 明るさ
- `ev3GetDistance()` = 距離
- `ev3GetMotorPosition(port)` = モーター①の位置 ①`"0","1","2","3"`
- `ev3MotorSetPower(port, power)` モーター①のパワーを②%にする ①`"0","1","2","3"`
- `ev3MotorTurnClockwise(port, time)` モーター①をこちら向きに②秒間回す ①`"0","1","2","3"`
- `ev3MotorTurnCounterClockwise(port, time)` モーター①をあちら向きに②秒間回す ①`"0","1","2","3"`
- `ev3WhenBrightnessLessThan(distance)` 開始 明るさ < ①のとき
- `ev3WhenButtonPressed(port)` 開始 ボタン①が押されたとき ①`"0","1","2","3"`
- `ev3WhenDistanceLessThan(distance)` 開始 距離 < ①のとき

### gdxfor

- `gdxforGetAcceleration(direction)` = ①方向への加速度 ①`"x","y","z"`
- `gdxforGetForce()` = force
- `gdxforGetSpinSpeed(direction)` = spin speed ① ①`"x","y","z"`
- `gdxforGetTilt(tilt)` = ①方向の傾き ①`"front","back","left","right"`
- `gdxforIsFreeFalling()` ? 落下中
- `gdxforIsTilted(tilt)` ? ①に傾いた ①`"front","back","left","right","any"`
- `gdxforWhenForcePushedOrPulled(push_pull)` 開始 force sensorが①とき ①`"pushed","pulled"`
- `gdxforWhenGesture(gesture)` 開始 ①とき ①`"shaken","started falling","turned face up","turned face down"`
- `gdxforWhenTilted(tilt)` 開始 ①に傾いたとき ①`"front","back","left","right","any"`

### makeymakey

- `makeymakeyWhenCodePressed(sequence)` 開始 when ① pressed in order
- `makeymakeyWhenMakeyKeyPressed(key)` 開始 when ① key pressed ①`"SPACE","UP","DOWN","RIGHT","LEFT","w","a","s","d","f","g"`

### microbit

- `microbitDisplayClear()` clear display
- `microbitDisplaySymbol(matrix)` ①を表示する
- `microbitDisplayText(text)` ①を表示する
- `microbitGetTiltAngle(direction)` = tilt angle ① ①`"front","back","left","right"`
- `microbitIsButtonPressed(btn)` ? ボタン①が押された
- `microbitIsTilted(direction)` ? ①に傾いた ①`"front","back","left","right","any"`
- `microbitWhenButtonPressed(btn)` 開始 ボタン①が押されたとき
- `microbitWhenGesture(gesture)` 開始 ①とき
- `microbitWhenPinConnected(pin)` 開始 ピン①がつながったとき ①`"0","1","2"`
- `microbitWhenTilted(direction)` 開始 ①に傾いたとき ①`"front","back","left","right","any"`

### wedo

- `wedo2GetDistance()` = 距離
- `wedo2GetTiltAngle(tilt_direction)` = ①方向の傾き ①`"up","down","left","right"`
- `wedo2IsTilted(tilt_direction_any)` ? ①に傾いた ①`"up","down","left","right","any"`
- `wedo2MotorOff(motor_id)` ①をオフにする ①`"motor","motor A","motor B","all motors"`
- `wedo2MotorOn(motor_id)` ①をオンにする ①`"motor","motor A","motor B","all motors"`
- `wedo2MotorOnFor(motor_id, duration)` ①を②秒間オンにする ①`"motor","motor A","motor B","all motors"`
- `wedo2SetLightHue(hue)` ライトの色を①にする
- `wedo2SetMotorDirection(motor_id, motor_direction)` ①の方向を②にする ①`"motor","motor A","motor B","all motors"` ②`"this way","that way","reverse"`
- `wedo2StartMotorPower(motor_id, power)` ①のパワーを②にする ①`"motor","motor A","motor B","all motors"`
- `wedo2WhenDistance(op, reference)` 開始 距離①②のとき
- `wedo2WhenTilted(tilt_direction_any)` 開始 ①に傾いたとき ①`"up","down","left","right","any"`
