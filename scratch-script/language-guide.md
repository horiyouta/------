# Scratch Script 1 言語ガイド

Scratch Script は Scratch 3 のプログラムを LLM と読み書きするためのテキスト形式です。命令名と引数名には Scratch の opcode とスロット名を使います。実行順は記述順です。

## LLM に渡す手順

- Studio で元の `.sb3` を開き、テキストを保存します。このガイドと `.scratchscript` を LLM に渡します。
- 例えば「このガイドの文法で、旗を押したときのスクリプトだけを変更してください。指定した変更に関係する部分だけを書き換え、対応する `@` ID と素材参照を保持してください。完成した全文を返してください」と頼めます。
- 編集結果を Studio のエディターに貼り付けるか、`.scratchscript` として開きます。元作品の素材を使う場合は、同じ画面で先に元の `.sb3` を開きます。プレビューを確認して `.sb3` を保存し、Scratch エディターで開きます。
- `.scratchscript` に入る素材情報は参照名とメタデータです。コスチューム・背景・音声の実データは元の `.sb3` から引き継ぎます。

## 最小のプログラム

```text
script {
  event_whenflagclicked()
  motion_gotoxy(X=0, Y=0)
  control_repeat(TIMES=12) {
    motion_movesteps(STEPS=10)
    motion_turnright(DEGREES=30)
  }
  looks_sayforsecs(MESSAGE="できた！", SECS=2)
}
```

`script { … }` を並べると独立したスタックになります。単一スタックの試し書きでは外側の `script` も省略できます。ステージとスプライトを省略した場合、背景とポインターのコスチュームを持つ新規作品を生成します。`#` または `//` から行末まではコメントです。文字列は二重引用符付きの JSON 文字列です。

## 作品とスプライト

```text
scratch 1
stage "Stage" {
  settings {"variables":{"score":["得点",0]},"broadcasts":{"ready":"開始"}}
  script {
    event_whenflagclicked()
    event_broadcast(BROADCAST_INPUT=broadcast("開始"))
  }
}
sprite "プレイヤー" {
  settings {"x":-60,"y":0,"size":80}
  script at [48, 48] {
    event_whenbroadcastreceived(BROADCAST_OPTION="開始")
    data_setvariableto(VARIABLE="得点", VALUE=0)
    control_if_else(CONDITION=operator_gt(OPERAND1=var("得点"), OPERAND2=2)) {
      looks_say(MESSAGE="クリア！")
    } else {
      data_changevariableby(VARIABLE="得点", VALUE=1)
    }
  }
}
```

- `scratch 1` は形式のバージョンです。`project {…}` は任意で、`monitors`、`extensions`、`extensionURLs`、`meta` などの作品情報を持ちます。
- 使う拡張だけを指定する `project {"extensions":["pen"]}` も有効です。Studio は省略された `meta.semver` に `"3.0.0"` を補います。元の作品に `meta` があれば、そのフィールドは引き継いでください。
- `stage` は1つまでです。`sprite "名前"` は複数書けます。`script at [x, y]` の座標はブロック編集エリア内での位置です。
- `state {…}` はターゲットの保存情報を丸ごと指定します。`settings {…}` は新規ターゲットの既定値に上書きする項目だけを指定します。インポートされた `state` には、素材、変数、リスト、メッセージ、コメント、スプライトの位置や大きさなどが入ります。
- `variables` は `{"ID":["名前",初期値]}`、`lists` は `{"ID":["名前",["項目"]]}`、`broadcasts` は `{"ID":"名前"}` です。クラウド変数では変数タプルの第3要素に `true` が入ります。
- `var("名前")` と `list("名前")` はターゲット内、次にステージで名前を探します。`broadcast("名前")` はステージのメッセージを探します。`var("名前", "ID")` のように名前と ID を明示できます。参照先の定義も合わせて用意してください。
- `@ "ID"` は Scratch 内で使われるブロック ID です。既存の行を編集するときは維持し、新規ブロックでは省略できます。同一ターゲットに複製するときは、新しいブロックとメニューの ID を省略するか、重複しない値を割り当てます。

## 引数と実行順

- `opcode(KEY=値, KEY2=値)` の順序は自由です。記号を含むカスタムブロックの引数名は `"引数ID"=値` のように引用します。括弧は引数がないときにも書きます。
- 数値、文字列、レポーターは `operator_add(NUM1=1, NUM2=motion_xposition())` のように書きます。真偽条件は `operator_equals(OPERAND1=1, OPERAND2=1)` のような真偽ブロックを入れます。空欄は省略するか `null` で指定します。
- `{…}` は `SUBSTACK`、`else {…}` は `SUBSTACK2` です。`control_if_else` の第2分岐には `else` を使います。イベントや定義の後に続く命令は、同じ `script` の次行へ書きます。
- ドロップダウンは Scratch が保存する値を書きます。`motion_goto(TO="_mouse_")`、`motion_setrotationstyle(STYLE="left-right")`、`event_whenkeypressed(KEY_OPTION="space")` などです。コスチューム、背景、音、スプライトを参照するメニューでは作品内の実名を使います。
- インポートされた `motion_goto(TO=menu("_random_", "m1"))` では `"_random_"` が選択値で `"m1"` がメニューブロックの ID です。選択肢だけを変える場合は最初の値を編集します。

## 保存情報を明示する書き方

- `field("値")` は `["値"]`、`field("値",null)` は `["値",null]`、`field("名前","ID")` は `["名前","ID"]` です。変数・リスト・メッセージの既存 ID を明示するときや、カタログにないフィールドに使います。
- `shadow(値)` は入力モード1（影ブロックがそのまま表示）、`connected(値)` はモード2（裏に影なし）、`withShadow(値,既定値)` はモード3（差し込まれた値と、外すと表示される影）です。`input(1, 値)`、`input(2, 値)`、`input(3, 値, 既定値)` と同じです。
- この3種類の入力の中では `literal(型番号,値,…)`、ブロック、`var(…)`、`list(…)`、`broadcast(…)`、`ref("ブロックID")` または `null` を使います。例は `motion_movesteps(STEPS=withShadow(motion_xposition(), literal(4, "10")))` です。
- `literal` の番号は Scratch の保存規則に従います。4 は数値、5 は正の数、6 は非負整数、7 は整数、8 は角度、9 は色（例 `"#ff8800"`）、10 は文字列、11 はメッセージ、12 は変数、13 はリストです。11〜13 には名前と ID を入れます。数値ブロックの値は一般に `"10"` のような文字列として保存されます。
- `meta {…}` はブロックに続けて書き、`mutation`、コメント ID などを保持します。`orphan "ID" {…}` は通常のスタックとして表現できない保存済みブロックを保持します。`parent`、`next`、`topLevel` は通常、スクリプトの構造から組み立てられます。
- カタログにない opcode も `example_extension(VALUE=shadow(literal(10, "値")), MODE=field("fast"))` のように明示できます。対応する拡張 ID、必要な URL と実行環境も揃えてください。Studio は拡張機能を実行せず、表示できる形でプレビューします。

## カスタムブロック

定義の `procedures_prototype` と呼び出しの `procedures_call` で `proccode`、引数 ID の順番、`warp` を揃えます。`%s` は文字列・数値の引数、`%b` は真偽引数です。`argumentids`、`argumentnames`、`argumentdefaults` は配列を格納した **JSON 文字列** です。引数のない定義では3つとも `"[]"` にします。

```text
script {
  procedures_definition(custom_block=shadow(procedures_prototype(steps=shadow(argument_reporter_string_number(VALUE="歩数"))) meta {"mutation":{"tagName":"mutation","children":[],"proccode":"進む %s","argumentids":"[\"steps\"]","argumentnames":"[\"歩数\"]","argumentdefaults":"[\"\"]","warp":"false"}}))
  motion_movesteps(STEPS=argument_reporter_string_number(VALUE="歩数"))
}
script {
  event_whenflagclicked()
  procedures_call(steps=shadow(literal(10,"25"))) meta {"mutation":{"tagName":"mutation","children":[],"proccode":"進む %s","argumentids":"[\"steps\"]","warp":"false"}}
}
```

Scratch の保存形式には、定義に接続された影ブロックと通常ブロックの両方があります。読み込んだコードでは元の接続方法を残してください。

## ブロックとメニューの一覧

署名は引数の記入例です。名前の後の `{…}` は本体の挿入位置を表します。選択値は保存値で、作品や実行環境に依存する動的メニューには例を記載しています。引数のない命令も `()` を付けます。


### カスタムブロック

- `argument_reporter_boolean(VALUE="真偽値")`
- `argument_reporter_string_number(VALUE="数値")`
- `procedures_call()`
- `procedures_definition(custom_block=shadow(procedures_prototype(…)))`
- `procedures_prototype()`

### boost

- `boost_getMotorPosition(MOTOR_REPORTER_ID="A")`。モーター〈MOTOR_REPORTER_ID〉の位置。`MOTOR_REPORTER_ID` の選択値 `"A"`、`"B"`、`"C"`、`"D"`
- `boost_getTiltAngle(TILT_DIRECTION="up")`。〈TILT_DIRECTION〉方向の傾き。`TILT_DIRECTION` の選択値 `"up"`、`"down"`、`"left"`、`"right"`
- `boost_menu_COLOR(COLOR="any")`。`COLOR` の選択値 `"red"`、`"blue"`、`"green"`、`"yellow"`、`"white"`、`"black"`、`"any"`
- `boost_menu_MOTOR_DIRECTION(MOTOR_DIRECTION="this way")`。`MOTOR_DIRECTION` の選択値 `"this way"`、`"that way"`、`"reverse"`
- `boost_menu_MOTOR_ID(MOTOR_ID="A")`。`MOTOR_ID` の選択値 `"A"`、`"B"`、`"C"`、`"D"`、`"AB"`、`"ABCD"`
- `boost_menu_MOTOR_REPORTER_ID(MOTOR_REPORTER_ID="A")`。`MOTOR_REPORTER_ID` の選択値 `"A"`、`"B"`、`"C"`、`"D"`
- `boost_menu_TILT_DIRECTION(TILT_DIRECTION="up")`。`TILT_DIRECTION` の選択値 `"up"`、`"down"`、`"left"`、`"right"`
- `boost_menu_TILT_DIRECTION_ANY(TILT_DIRECTION_ANY="any")`。`TILT_DIRECTION_ANY` の選択値 `"up"`、`"down"`、`"left"`、`"right"`、`"any"`
- `boost_motorOff(MOTOR_ID="A")`。モーター〈MOTOR_ID〉をオフにする。`MOTOR_ID` の選択値 `"A"`、`"B"`、`"C"`、`"D"`、`"AB"`、`"ABCD"`
- `boost_motorOn(MOTOR_ID="A")`。モーター〈MOTOR_ID〉をオンにする。`MOTOR_ID` の選択値 `"A"`、`"B"`、`"C"`、`"D"`、`"AB"`、`"ABCD"`
- `boost_motorOnFor(MOTOR_ID="A", DURATION=1)`。モーター〈MOTOR_ID〉を〈DURATION〉秒間オンにする。`MOTOR_ID` の選択値 `"A"`、`"B"`、`"C"`、`"D"`、`"AB"`、`"ABCD"`
- `boost_motorOnForRotation(MOTOR_ID="A", ROTATION=1)`。モーター〈MOTOR_ID〉を〈ROTATION〉回転させる。`MOTOR_ID` の選択値 `"A"`、`"B"`、`"C"`、`"D"`、`"AB"`、`"ABCD"`
- `boost_seeingColor(COLOR="any")`。〈COLOR〉 を見ている？。`COLOR` の選択値 `"red"`、`"blue"`、`"green"`、`"yellow"`、`"white"`、`"black"`、`"any"`
- `boost_setLightHue(HUE=50)`。ライトの色を〈HUE〉にする
- `boost_setMotorDirection(MOTOR_ID="A", MOTOR_DIRECTION="this way")`。モーター〈MOTOR_ID〉の向きを〈MOTOR_DIRECTION〉にする。`MOTOR_ID` の選択値 `"A"`、`"B"`、`"C"`、`"D"`、`"AB"`、`"ABCD"`。`MOTOR_DIRECTION` の選択値 `"this way"`、`"that way"`、`"reverse"`
- `boost_setMotorPower(MOTOR_ID="ABCD", POWER=100)`。モーター〈MOTOR_ID〉の速さを〈POWER〉%にする。`MOTOR_ID` の選択値 `"A"`、`"B"`、`"C"`、`"D"`、`"AB"`、`"ABCD"`
- `boost_whenColor(COLOR="any")`。〈COLOR〉 を見たとき。`COLOR` の選択値 `"red"`、`"blue"`、`"green"`、`"yellow"`、`"white"`、`"black"`、`"any"`
- `boost_whenTilted(TILT_DIRECTION_ANY="any")`。〈TILT_DIRECTION_ANY〉に傾いたとき。`TILT_DIRECTION_ANY` の選択値 `"up"`、`"down"`、`"left"`、`"right"`、`"any"`

### 制御

- `control_create_clone_of(CLONE_OPTION="_myself_")`。〈CLONE_OPTION〉 のクローンを作る。`CLONE_OPTION` の選択値 `"_myself_"`
- `control_create_clone_of_menu(CLONE_OPTION="_myself_")`。`CLONE_OPTION` の選択値 `"_myself_"`
- `control_delete_this_clone()`。このクローンを削除する
- `control_forever() {…}`。ずっと
- `control_if(CONDITION=真偽ブロック) {…}`。もし 〈CONDITION〉 なら
- `control_if_else(CONDITION=真偽ブロック) {…} else {…}`。もし 〈CONDITION〉 なら
- `control_repeat(TIMES=10) {…}`。〈TIMES〉 回繰り返す
- `control_repeat_until(CONDITION=真偽ブロック) {…}`。〈CONDITION〉 まで繰り返す
- `control_start_as_clone()`。クローンされたとき
- `control_stop(STOP_OPTION="all")`。 〈STOP_OPTION〉。`STOP_OPTION` の選択値 `"all"`、`"this script"`、`"other scripts in sprite"`
- `control_wait(DURATION=1)`。〈DURATION〉 秒待つ
- `control_wait_until(CONDITION=真偽ブロック)`。〈CONDITION〉 まで待つ

### リスト

- `data_addtolist(LIST="名前", ITEM="なにか")`。〈ITEM〉 を 〈LIST〉 に追加する
- `data_deletealloflist(LIST="名前")`。〈LIST〉のすべてを削除する
- `data_deleteoflist(LIST="名前", INDEX=1)`。〈LIST〉 の 〈INDEX〉 番目を削除する
- `data_hidelist(LIST="名前")`。リスト 〈LIST〉 を隠す
- `data_insertatlist(LIST="名前", INDEX=1, ITEM="なにか")`。〈LIST〉 の 〈INDEX〉 番目に 〈ITEM〉 を挿入する
- `data_itemnumoflist(LIST="名前", ITEM="なにか")`。〈LIST〉中の〈ITEM〉の場所
- `data_itemoflist(LIST="名前", INDEX=1)`。〈LIST〉 の 〈INDEX〉 番目
- `data_lengthoflist(LIST="名前")`。〈LIST〉 の長さ
- `data_listcontainsitem(LIST="名前", ITEM="なにか")`。〈LIST〉 に 〈ITEM〉 が含まれる
- `data_listcontents(LIST="名前")`
- `data_replaceitemoflist(LIST="名前", INDEX=1, ITEM="なにか")`。〈LIST〉 の 〈INDEX〉 番目を 〈ITEM〉 で置き換える
- `data_showlist(LIST="名前")`。リスト 〈LIST〉 を表示する

### 変数

- `data_changevariableby(VARIABLE="名前", VALUE=1)`。〈VARIABLE〉 を 〈VALUE〉 ずつ変える
- `data_hidevariable(VARIABLE="名前")`。変数 〈VARIABLE〉 を隠す
- `data_setvariableto(VARIABLE="名前", VALUE="0")`。〈VARIABLE〉 を 〈VALUE〉 にする
- `data_showvariable(VARIABLE="名前")`。変数 〈VARIABLE〉 を表示する
- `data_variable(VARIABLE="名前")`

### ev3

- `ev3_beep(NOTE="60", TIME=0.5)`。beep note 〈NOTE〉 for 〈TIME〉 secs
- `ev3_buttonPressed(PORT="0")`。ボタン〈PORT〉が押された。`PORT` の選択値 `"0"`、`"1"`、`"2"`、`"3"`
- `ev3_getBrightness()`。明るさ
- `ev3_getDistance()`。距離
- `ev3_getMotorPosition(PORT="0")`。モーター〈PORT〉の位置。`PORT` の選択値 `"0"`、`"1"`、`"2"`、`"3"`
- `ev3_menu_motorPorts(motorPorts="0")`。`motorPorts` の選択値 `"0"`、`"1"`、`"2"`、`"3"`
- `ev3_menu_sensorPorts(sensorPorts="0")`。`sensorPorts` の選択値 `"0"`、`"1"`、`"2"`、`"3"`
- `ev3_motorSetPower(PORT="0", POWER=100)`。モーター〈PORT〉のパワーを〈POWER〉%にする。`PORT` の選択値 `"0"`、`"1"`、`"2"`、`"3"`
- `ev3_motorTurnClockwise(PORT="0", TIME=1)`。モーター〈PORT〉をこちら向きに〈TIME〉秒間回す。`PORT` の選択値 `"0"`、`"1"`、`"2"`、`"3"`
- `ev3_motorTurnCounterClockwise(PORT="0", TIME=1)`。モーター〈PORT〉をあちら向きに〈TIME〉秒間回す。`PORT` の選択値 `"0"`、`"1"`、`"2"`、`"3"`
- `ev3_whenBrightnessLessThan(DISTANCE=50)`。明るさ < 〈DISTANCE〉のとき
- `ev3_whenButtonPressed(PORT="0")`。ボタン〈PORT〉が押されたとき。`PORT` の選択値 `"0"`、`"1"`、`"2"`、`"3"`
- `ev3_whenDistanceLessThan(DISTANCE=5)`。距離 < 〈DISTANCE〉のとき

### イベント

- `event_broadcast(BROADCAST_INPUT=broadcast("名前"))`。〈BROADCAST_INPUT〉 を送る
- `event_broadcastandwait(BROADCAST_INPUT=broadcast("名前"))`。〈BROADCAST_INPUT〉 を送って待つ
- `event_whenbackdropswitchesto(BACKDROP="背景1")`。背景が 〈BACKDROP〉 になったとき
- `event_whenbroadcastreceived(BROADCAST_OPTION="名前")`。〈BROADCAST_OPTION〉 を受け取ったとき
- `event_whenflagclicked()`。@greenFlag が押されたとき
- `event_whengreaterthan(WHENGREATERTHANMENU="LOUDNESS", VALUE=10)`。〈WHENGREATERTHANMENU〉 > 〈VALUE〉 のとき。`WHENGREATERTHANMENU` の選択値 `"LOUDNESS"`、`"TIMER"`
- `event_whenkeypressed(KEY_OPTION="space")`。〈KEY_OPTION〉 キーが押されたとき。`KEY_OPTION` の選択値 `"space"`、`"up arrow"`、`"down arrow"`、`"right arrow"`、`"left arrow"`、`"enter"`、`"any"`、`"a"`、`"b"`、`"c"`、`"d"`、`"e"`、`"f"`、`"g"`、`"h"`、`"i"`、`"j"`、`"k"`、`"l"`、`"m"`、`"n"`、`"o"`、`"p"`、`"q"`、`"r"`、`"s"`、`"t"`、`"u"`、`"v"`、`"w"`、`"x"`、`"y"`、`"z"`、`"0"`、`"1"`、`"2"`、`"3"`、`"4"`、`"5"`、`"6"`、`"7"`、`"8"`、`"9"`
- `event_whenstageclicked()`。ステージが押されたとき。ステージ用
- `event_whenthisspriteclicked()`。このスプライトが押されたとき

### 顔検出

- `faceSensing_faceIsDetected()`。顔が検出された
- `faceSensing_faceSize()`。顔の大きさ
- `faceSensing_faceTilt()`。首の傾き
- `faceSensing_goToPart(PART="2")`。〈PART〉へ行く。`PART` の選択値 `"0"`、`"1"`、`"2"`、`"3"`、`"4"`、`"5"`、`"6"`、`"7"`
- `faceSensing_pointInFaceTiltDirection()`。首の向きへ向ける
- `faceSensing_setSizeToFaceSize()`。大きさを顔の大きさにする
- `faceSensing_whenFaceDetected()`。顔が検出されたとき
- `faceSensing_whenSpriteTouchesPart(PART="2")`。このスプライトが〈PART〉に触れたとき。`PART` の選択値 `"0"`、`"1"`、`"2"`、`"3"`、`"4"`、`"5"`、`"6"`、`"7"`
- `faceSensing_whenTilted(DIRECTION="left")`。首が〈DIRECTION〉に傾いたとき。`DIRECTION` の選択値 `"left"`、`"right"`

### gdxfor

- `gdxfor_getAcceleration(DIRECTION="x")`。〈DIRECTION〉方向への加速度。`DIRECTION` の選択値 `"x"`、`"y"`、`"z"`
- `gdxfor_getForce()`。force
- `gdxfor_getSpinSpeed(DIRECTION="z")`。spin speed 〈DIRECTION〉。`DIRECTION` の選択値 `"x"`、`"y"`、`"z"`
- `gdxfor_getTilt(TILT="front")`。〈TILT〉方向の傾き。`TILT` の選択値 `"front"`、`"back"`、`"left"`、`"right"`
- `gdxfor_isFreeFalling()`。落下中
- `gdxfor_isTilted(TILT="any")`。〈TILT〉に傾いた。`TILT` の選択値 `"front"`、`"back"`、`"left"`、`"right"`、`"any"`
- `gdxfor_menu_axisOptions(axisOptions="z")`。`axisOptions` の選択値 `"x"`、`"y"`、`"z"`
- `gdxfor_menu_gestureOptions(gestureOptions="shaken")`。`gestureOptions` の選択値 `"shaken"`、`"started falling"`、`"turned face up"`、`"turned face down"`
- `gdxfor_menu_pushPullOptions(pushPullOptions="pushed")`。`pushPullOptions` の選択値 `"pushed"`、`"pulled"`
- `gdxfor_menu_tiltAnyOptions(tiltAnyOptions="any")`。`tiltAnyOptions` の選択値 `"front"`、`"back"`、`"left"`、`"right"`、`"any"`
- `gdxfor_menu_tiltOptions(tiltOptions="front")`。`tiltOptions` の選択値 `"front"`、`"back"`、`"left"`、`"right"`
- `gdxfor_whenForcePushedOrPulled(PUSH_PULL="pushed")`。force sensorが〈PUSH_PULL〉とき。`PUSH_PULL` の選択値 `"pushed"`、`"pulled"`
- `gdxfor_whenGesture(GESTURE="shaken")`。〈GESTURE〉とき。`GESTURE` の選択値 `"shaken"`、`"started falling"`、`"turned face up"`、`"turned face down"`
- `gdxfor_whenTilted(TILT="any")`。〈TILT〉に傾いたとき。`TILT` の選択値 `"front"`、`"back"`、`"left"`、`"right"`、`"any"`

### 見た目

- `looks_backdropnumbername(NUMBER_NAME="number")`。背景の 〈NUMBER_NAME〉。`NUMBER_NAME` の選択値 `"number"`、`"name"`
- `looks_backdrops(BACKDROP="背景1")`。`BACKDROP` の選択値 `"next backdrop"`、`"previous backdrop"`、`"random backdrop"`、`"背景1"`
- `looks_changeeffectby(EFFECT="COLOR", CHANGE=25)`。〈EFFECT〉 の効果を 〈CHANGE〉 ずつ変える。`EFFECT` の選択値 `"COLOR"`、`"FISHEYE"`、`"WHIRL"`、`"PIXELATE"`、`"MOSAIC"`、`"BRIGHTNESS"`、`"GHOST"`
- `looks_changesizeby(CHANGE=10)`。大きさを 〈CHANGE〉 ずつ変える
- `looks_cleargraphiceffects()`。画像効果をなくす
- `looks_costume(COSTUME="Apple")`
- `looks_costumenumbername(NUMBER_NAME="number")`。コスチュームの 〈NUMBER_NAME〉。`NUMBER_NAME` の選択値 `"number"`、`"name"`
- `looks_goforwardbackwardlayers(FORWARD_BACKWARD="forward", NUM=1)`。〈NUM〉 層 〈FORWARD_BACKWARD〉。`FORWARD_BACKWARD` の選択値 `"forward"`、`"backward"`
- `looks_gotofrontback(FRONT_BACK="front")`。〈FRONT_BACK〉 へ移動する。`FRONT_BACK` の選択値 `"front"`、`"back"`
- `looks_hide()`。隠す
- `looks_nextbackdrop()`。次の背景にする
- `looks_nextcostume()`。次のコスチュームにする
- `looks_say(MESSAGE="こんにちは!")`。〈MESSAGE〉 と言う
- `looks_sayforsecs(MESSAGE="こんにちは!", SECS=2)`。〈MESSAGE〉 と 〈SECS〉 秒言う
- `looks_seteffectto(EFFECT="COLOR", VALUE=0)`。〈EFFECT〉 の効果を 〈VALUE〉 にする。`EFFECT` の選択値 `"COLOR"`、`"FISHEYE"`、`"WHIRL"`、`"PIXELATE"`、`"MOSAIC"`、`"BRIGHTNESS"`、`"GHOST"`
- `looks_setsizeto(SIZE=100)`。大きさを 〈SIZE〉 %にする
- `looks_show()`。表示する
- `looks_size()`。大きさ
- `looks_switchbackdropto(BACKDROP="背景1")`。背景を 〈BACKDROP〉 にする。`BACKDROP` の選択値 `"next backdrop"`、`"previous backdrop"`、`"random backdrop"`、`"背景1"`
- `looks_switchbackdroptoandwait(BACKDROP="背景1")`。背景を 〈BACKDROP〉 にして待つ。ステージ用。`BACKDROP` の選択値 `"next backdrop"`、`"previous backdrop"`、`"random backdrop"`、`"背景1"`
- `looks_switchcostumeto(COSTUME="Apple")`。コスチュームを 〈COSTUME〉 にする
- `looks_think(MESSAGE="うーん...")`。〈MESSAGE〉 と考える
- `looks_thinkforsecs(MESSAGE="うーん...", SECS=2)`。〈MESSAGE〉 と 〈SECS〉 秒考える

### makeymakey

- `makeymakey_menu_KEY(KEY="SPACE")`。`KEY` の選択値 `"SPACE"`、`"UP"`、`"DOWN"`、`"RIGHT"`、`"LEFT"`、`"w"`、`"a"`、`"s"`、`"d"`、`"f"`、`"g"`
- `makeymakey_menu_SEQUENCE(SEQUENCE="LEFT UP RIGHT")`
- `makeymakey_whenCodePressed(SEQUENCE="LEFT UP RIGHT")`。when 〈SEQUENCE〉 pressed in order
- `makeymakey_whenMakeyKeyPressed(KEY="SPACE")`。when 〈KEY〉 key pressed。`KEY` の選択値 `"SPACE"`、`"UP"`、`"DOWN"`、`"RIGHT"`、`"LEFT"`、`"w"`、`"a"`、`"s"`、`"d"`、`"f"`、`"g"`

### 入力部品

- `matrix(MATRIX="0101010101100010101000100")`
- `note(NOTE="60")`

### microbit

- `microbit_displayClear()`。clear display
- `microbit_displaySymbol(MATRIX="0101010101100010101000100")`。〈MATRIX〉を表示する
- `microbit_displayText(TEXT="Hello!")`。〈TEXT〉を表示する
- `microbit_getTiltAngle(DIRECTION="front")`。tilt angle 〈DIRECTION〉。`DIRECTION` の選択値 `"front"`、`"back"`、`"left"`、`"right"`
- `microbit_isButtonPressed(BTN="A")`。ボタン〈BTN〉が押された
- `microbit_isTilted(DIRECTION="any")`。〈DIRECTION〉に傾いた。`DIRECTION` の選択値 `"front"`、`"back"`、`"left"`、`"right"`、`"any"`
- `microbit_menu_buttons(buttons="A")`
- `microbit_menu_gestures(gestures="moved")`
- `microbit_menu_tiltDirection(tiltDirection="front")`。`tiltDirection` の選択値 `"front"`、`"back"`、`"left"`、`"right"`
- `microbit_menu_tiltDirectionAny(tiltDirectionAny="any")`。`tiltDirectionAny` の選択値 `"front"`、`"back"`、`"left"`、`"right"`、`"any"`
- `microbit_menu_touchPins(touchPins="0")`。`touchPins` の選択値 `"0"`、`"1"`、`"2"`
- `microbit_whenButtonPressed(BTN="A")`。ボタン〈BTN〉が押されたとき
- `microbit_whenGesture(GESTURE="moved")`。〈GESTURE〉とき
- `microbit_whenPinConnected(PIN="0")`。ピン〈PIN〉がつながったとき。`PIN` の選択値 `"0"`、`"1"`、`"2"`
- `microbit_whenTilted(DIRECTION="any")`。〈DIRECTION〉に傾いたとき。`DIRECTION` の選択値 `"front"`、`"back"`、`"left"`、`"right"`、`"any"`

### 動き

- `motion_changexby(DX=10)`。x座標を 〈DX〉 ずつ変える
- `motion_changeyby(DY=10)`。y座標を 〈DY〉 ずつ変える
- `motion_direction()`。向き
- `motion_glidesecstoxy(SECS=1, X=0, Y=0)`。〈SECS〉 秒でx座標を 〈X〉 に、y座標を 〈Y〉 に変える
- `motion_glideto(SECS=1, TO="_random_")`。〈SECS〉 秒で 〈TO〉 へ行く。`TO` の選択値 `"_random_"`、`"_mouse_"`
- `motion_glideto_menu(TO="_random_")`。`TO` の選択値 `"_random_"`、`"_mouse_"`
- `motion_goto(TO="_random_")`。〈TO〉 へ行く。`TO` の選択値 `"_random_"`、`"_mouse_"`
- `motion_goto_menu(TO="_random_")`。`TO` の選択値 `"_random_"`、`"_mouse_"`
- `motion_gotoxy(X=0, Y=0)`。x座標を 〈X〉 、y座標を 〈Y〉 にする
- `motion_ifonedgebounce()`。もし端に着いたら、跳ね返る
- `motion_movesteps(STEPS=10)`。〈STEPS〉 歩動かす
- `motion_pointindirection(DIRECTION=90)`。〈DIRECTION〉 度に向ける
- `motion_pointtowards(TOWARDS="_mouse_")`。〈TOWARDS〉 へ向ける。`TOWARDS` の選択値 `"_mouse_"`
- `motion_pointtowards_menu(TOWARDS="_mouse_")`。`TOWARDS` の選択値 `"_mouse_"`
- `motion_setrotationstyle(STYLE="left-right")`。回転方法を 〈STYLE〉 にする。`STYLE` の選択値 `"left-right"`、`"don't rotate"`、`"all around"`
- `motion_setx(X=0)`。x座標を 〈X〉 にする
- `motion_sety(Y=0)`。y座標を 〈Y〉 にする
- `motion_turnleft(DEGREES=15)`。 〈DEGREES〉 度回す
- `motion_turnright(DEGREES=15)`。 〈DEGREES〉 度回す
- `motion_xposition()`。x座標
- `motion_yposition()`。y座標

### 音楽

- `music_changeTempo(TEMPO=20)`。テンポを〈TEMPO〉ずつ変える
- `music_getTempo()`。テンポ
- `music_menu_DRUM(DRUM="1")`
- `music_menu_INSTRUMENT(INSTRUMENT="1")`
- `music_playDrumForBeats(DRUM="1", BEATS=0.25)`。〈DRUM〉のドラムを〈BEATS〉拍鳴らす
- `music_playNoteForBeats(NOTE="60", BEATS=0.25)`。〈NOTE〉の音符を〈BEATS〉拍鳴らす
- `music_restForBeats(BEATS=0.25)`。〈BEATS〉拍休む
- `music_setInstrument(INSTRUMENT="1")`。楽器を〈INSTRUMENT〉にする
- `music_setTempo(TEMPO=60)`。テンポを〈TEMPO〉にする

### 演算

- `operator_add(NUM1=0, NUM2=0)`。〈NUM1〉 + 〈NUM2〉
- `operator_and(OPERAND1=真偽ブロック, OPERAND2=真偽ブロック)`。〈OPERAND1〉 かつ 〈OPERAND2〉
- `operator_contains(STRING1="りんご", STRING2="り")`。〈STRING1〉 に 〈STRING2〉 が含まれる
- `operator_divide(NUM1=0, NUM2=0)`。〈NUM1〉 / 〈NUM2〉
- `operator_equals(OPERAND1="", OPERAND2="50")`。〈OPERAND1〉 = 〈OPERAND2〉
- `operator_gt(OPERAND1="", OPERAND2="50")`。〈OPERAND1〉 > 〈OPERAND2〉
- `operator_join(STRING1="りんご ", STRING2="バナナ")`。〈STRING1〉 と 〈STRING2〉
- `operator_length(STRING="りんご")`。〈STRING〉 の長さ
- `operator_letter_of(STRING="りんご", LETTER=1)`。〈LETTER〉 の 〈STRING〉 番目の文字
- `operator_lt(OPERAND1="", OPERAND2="50")`。〈OPERAND1〉 < 〈OPERAND2〉
- `operator_mathop(OPERATOR="abs", NUM=0)`。〈NUM〉 の 〈OPERATOR〉。`OPERATOR` の選択値 `"abs"`、`"floor"`、`"ceiling"`、`"sqrt"`、`"sin"`、`"cos"`、`"tan"`、`"asin"`、`"acos"`、`"atan"`、`"ln"`、`"log"`、`"e ^"`、`"10 ^"`
- `operator_mod(NUM1=0, NUM2=0)`。〈NUM1〉 を 〈NUM2〉 で割った余り
- `operator_multiply(NUM1=0, NUM2=0)`。〈NUM1〉 * 〈NUM2〉
- `operator_not(OPERAND=真偽ブロック)`。〈OPERAND〉 ではない
- `operator_or(OPERAND1=真偽ブロック, OPERAND2=真偽ブロック)`。〈OPERAND1〉 または 〈OPERAND2〉
- `operator_random(FROM=1, TO=10)`。〈FROM〉 から 〈TO〉 までの乱数
- `operator_round(NUM=0)`。〈NUM〉 を四捨五入
- `operator_subtract(NUM1=0, NUM2=0)`。〈NUM1〉 - 〈NUM2〉

### ペン

- `pen_changePenColorParamBy(COLOR_PARAM="color", VALUE=10)`。change pen 〈COLOR_PARAM〉 by 〈VALUE〉。`COLOR_PARAM` の選択値 `"color"`、`"saturation"`、`"brightness"`、`"transparency"`
- `pen_changePenSizeBy(SIZE=1)`。change pen size by 〈SIZE〉
- `pen_clear()`。全部消す
- `pen_menu_colorParam(colorParam="color")`。`colorParam` の選択値 `"color"`、`"saturation"`、`"brightness"`、`"transparency"`
- `pen_penDown()`。ペンを下ろす
- `pen_penUp()`。ペンを上げる
- `pen_setPenColorParamTo(COLOR_PARAM="color", VALUE=50)`。set pen 〈COLOR_PARAM〉 to 〈VALUE〉。`COLOR_PARAM` の選択値 `"color"`、`"saturation"`、`"brightness"`、`"transparency"`
- `pen_setPenColorToColor(COLOR="#9a5376")`。set pen color to 〈COLOR〉
- `pen_setPenSizeTo(SIZE=1)`。set pen size to 〈SIZE〉
- `pen_stamp()`。スタンプ

### 調べる

- `sensing_answer()`。答え
- `sensing_askandwait(QUESTION="あなたの名前は何ですか?")`。〈QUESTION〉 と聞いて待つ
- `sensing_coloristouchingcolor(COLOR="#64305b", COLOR2="#e73bd4")`。〈COLOR〉 色が 〈COLOR2〉 色に触れた
- `sensing_current(CURRENTMENU="YEAR")`。現在の 〈CURRENTMENU〉。`CURRENTMENU` の選択値 `"YEAR"`、`"MONTH"`、`"DATE"`、`"DAYOFWEEK"`、`"HOUR"`、`"MINUTE"`、`"SECOND"`
- `sensing_dayssince2000()`。2000年からの日数
- `sensing_distanceto(DISTANCETOMENU="_mouse_")`。〈DISTANCETOMENU〉 までの距離。`DISTANCETOMENU` の選択値 `"_mouse_"`
- `sensing_distancetomenu(DISTANCETOMENU="_mouse_")`。`DISTANCETOMENU` の選択値 `"_mouse_"`
- `sensing_keyoptions(KEY_OPTION="space")`。`KEY_OPTION` の選択値 `"space"`、`"up arrow"`、`"down arrow"`、`"right arrow"`、`"left arrow"`、`"enter"`、`"any"`、`"a"`、`"b"`、`"c"`、`"d"`、`"e"`、`"f"`、`"g"`、`"h"`、`"i"`、`"j"`、`"k"`、`"l"`、`"m"`、`"n"`、`"o"`、`"p"`、`"q"`、`"r"`、`"s"`、`"t"`、`"u"`、`"v"`、`"w"`、`"x"`、`"y"`、`"z"`、`"0"`、`"1"`、`"2"`、`"3"`、`"4"`、`"5"`、`"6"`、`"7"`、`"8"`、`"9"`
- `sensing_keypressed(KEY_OPTION="space")`。〈KEY_OPTION〉 キーが押された。`KEY_OPTION` の選択値 `"space"`、`"up arrow"`、`"down arrow"`、`"right arrow"`、`"left arrow"`、`"enter"`、`"any"`、`"a"`、`"b"`、`"c"`、`"d"`、`"e"`、`"f"`、`"g"`、`"h"`、`"i"`、`"j"`、`"k"`、`"l"`、`"m"`、`"n"`、`"o"`、`"p"`、`"q"`、`"r"`、`"s"`、`"t"`、`"u"`、`"v"`、`"w"`、`"x"`、`"y"`、`"z"`、`"0"`、`"1"`、`"2"`、`"3"`、`"4"`、`"5"`、`"6"`、`"7"`、`"8"`、`"9"`
- `sensing_loudness()`。音量
- `sensing_mousedown()`。マウスが押された
- `sensing_mousex()`。マウスのx座標
- `sensing_mousey()`。マウスのy座標
- `sensing_of(PROPERTY="backdrop #", OBJECT="_stage_")`。〈OBJECT〉 の 〈PROPERTY〉。`PROPERTY` の選択値 `"backdrop #"`、`"backdrop name"`、`"volume"`、`"x position"`、`"y position"`、`"direction"`、`"costume #"`、`"costume name"`、`"size"`。`OBJECT` の選択値 `"_stage_"`
- `sensing_of_object_menu(OBJECT="_stage_")`。`OBJECT` の選択値 `"_stage_"`
- `sensing_online()`。オンライン
- `sensing_resettimer()`。タイマーをリセット
- `sensing_setdragmode(DRAG_MODE="draggable")`。ドラッグ 〈DRAG_MODE〉 ようにする。`DRAG_MODE` の選択値 `"draggable"`、`"not draggable"`
- `sensing_timer()`。タイマー
- `sensing_touchingcolor(COLOR="#637b41")`。〈COLOR〉 色に触れた
- `sensing_touchingobject(TOUCHINGOBJECTMENU="_mouse_")`。〈TOUCHINGOBJECTMENU〉 に触れた。`TOUCHINGOBJECTMENU` の選択値 `"_mouse_"`、`"_edge_"`
- `sensing_touchingobjectmenu(TOUCHINGOBJECTMENU="_mouse_")`。`TOUCHINGOBJECTMENU` の選択値 `"_mouse_"`、`"_edge_"`
- `sensing_username()`。ユーザー名

### 音

- `sound_changeeffectby(EFFECT="PITCH", VALUE=10)`。〈EFFECT〉 の効果を 〈VALUE〉 ずつ変える。`EFFECT` の選択値 `"PITCH"`、`"PAN"`
- `sound_changevolumeby(VOLUME=-10)`。音量を 〈VOLUME〉 ずつ変える
- `sound_cleareffects()`。音の効果をなくす
- `sound_play(SOUND_MENU="Pop")`。〈SOUND_MENU〉 の音を鳴らす
- `sound_playuntildone(SOUND_MENU="Pop")`。終わるまで 〈SOUND_MENU〉 の音を鳴らす
- `sound_seteffectto(EFFECT="PITCH", VALUE=100)`。〈EFFECT〉 の効果を 〈VALUE〉 にする。`EFFECT` の選択値 `"PITCH"`、`"PAN"`
- `sound_setvolumeto(VOLUME=100)`。音量を 〈VOLUME〉 %にする
- `sound_sounds_menu(SOUND_MENU="Pop")`
- `sound_stopallsounds()`。すべての音を止める
- `sound_volume()`。音量

### 音声合成

- `text2speech_menu_languages(languages="ja")`
- `text2speech_menu_voices(voices="ALTO")`。`voices` の選択値 `"ALTO"`、`"TENOR"`、`"SQUEAK"`、`"GIANT"`、`"KITTEN"`
- `text2speech_setLanguage(LANGUAGE="ja")`。set language to 〈LANGUAGE〉
- `text2speech_setVoice(VOICE="ALTO")`。set voice to 〈VOICE〉。`VOICE` の選択値 `"ALTO"`、`"TENOR"`、`"SQUEAK"`、`"GIANT"`、`"KITTEN"`
- `text2speech_speakAndWait(WORDS="こんにちは")`。speak 〈WORDS〉

### 翻訳

- `translate_getTranslate(WORDS="こんにちは", LANGUAGE="tr")`。translate 〈WORDS〉 to 〈LANGUAGE〉
- `translate_getViewerLanguage()`。language
- `translate_menu_languages(languages="tr")`

### ビデオモーションセンサー

- `videoSensing_menu_ATTRIBUTE(ATTRIBUTE="motion")`。`ATTRIBUTE` の選択値 `"motion"`、`"direction"`
- `videoSensing_menu_SUBJECT(SUBJECT="this sprite")`。`SUBJECT` の選択値 `"this sprite"`、`"Stage"`
- `videoSensing_menu_VIDEO_STATE(VIDEO_STATE="on")`。`VIDEO_STATE` の選択値 `"off"`、`"on"`、`"on-flipped"`
- `videoSensing_setVideoTransparency(TRANSPARENCY=50)`。ビデオの透明度を〈TRANSPARENCY〉にする
- `videoSensing_videoOn(SUBJECT="this sprite", ATTRIBUTE="motion")`。〈SUBJECT〉のビデオの〈ATTRIBUTE〉。`SUBJECT` の選択値 `"this sprite"`、`"Stage"`。`ATTRIBUTE` の選択値 `"motion"`、`"direction"`
- `videoSensing_videoToggle(VIDEO_STATE="on")`。ビデオを〈VIDEO_STATE〉にする。`VIDEO_STATE` の選択値 `"off"`、`"on"`、`"on-flipped"`
- `videoSensing_whenMotionGreaterThan(REFERENCE=10)`。ビデオモーション > 〈REFERENCE〉のとき

### wedo

- `wedo2_getDistance()`。距離
- `wedo2_getTiltAngle(TILT_DIRECTION="up")`。〈TILT_DIRECTION〉方向の傾き。`TILT_DIRECTION` の選択値 `"up"`、`"down"`、`"left"`、`"right"`
- `wedo2_isTilted(TILT_DIRECTION_ANY="any")`。〈TILT_DIRECTION_ANY〉に傾いた。`TILT_DIRECTION_ANY` の選択値 `"up"`、`"down"`、`"left"`、`"right"`、`"any"`
- `wedo2_menu_MOTOR_DIRECTION(MOTOR_DIRECTION="this way")`。`MOTOR_DIRECTION` の選択値 `"this way"`、`"that way"`、`"reverse"`
- `wedo2_menu_MOTOR_ID(MOTOR_ID="motor")`。`MOTOR_ID` の選択値 `"motor"`、`"motor A"`、`"motor B"`、`"all motors"`
- `wedo2_menu_OP(OP="<")`
- `wedo2_menu_TILT_DIRECTION(TILT_DIRECTION="up")`。`TILT_DIRECTION` の選択値 `"up"`、`"down"`、`"left"`、`"right"`
- `wedo2_menu_TILT_DIRECTION_ANY(TILT_DIRECTION_ANY="any")`。`TILT_DIRECTION_ANY` の選択値 `"up"`、`"down"`、`"left"`、`"right"`、`"any"`
- `wedo2_motorOff(MOTOR_ID="motor")`。〈MOTOR_ID〉をオフにする。`MOTOR_ID` の選択値 `"motor"`、`"motor A"`、`"motor B"`、`"all motors"`
- `wedo2_motorOn(MOTOR_ID="motor")`。〈MOTOR_ID〉をオンにする。`MOTOR_ID` の選択値 `"motor"`、`"motor A"`、`"motor B"`、`"all motors"`
- `wedo2_motorOnFor(MOTOR_ID="motor", DURATION=1)`。〈MOTOR_ID〉を〈DURATION〉秒間オンにする。`MOTOR_ID` の選択値 `"motor"`、`"motor A"`、`"motor B"`、`"all motors"`
- `wedo2_setLightHue(HUE=50)`。ライトの色を〈HUE〉にする
- `wedo2_setMotorDirection(MOTOR_ID="motor", MOTOR_DIRECTION="this way")`。〈MOTOR_ID〉の方向を〈MOTOR_DIRECTION〉にする。`MOTOR_ID` の選択値 `"motor"`、`"motor A"`、`"motor B"`、`"all motors"`。`MOTOR_DIRECTION` の選択値 `"this way"`、`"that way"`、`"reverse"`
- `wedo2_startMotorPower(MOTOR_ID="motor", POWER=100)`。〈MOTOR_ID〉のパワーを〈POWER〉にする。`MOTOR_ID` の選択値 `"motor"`、`"motor A"`、`"motor B"`、`"all motors"`
- `wedo2_whenDistance(OP="<", REFERENCE=50)`。距離〈OP〉〈REFERENCE〉のとき
- `wedo2_whenTilted(TILT_DIRECTION_ANY="any")`。〈TILT_DIRECTION_ANY〉に傾いたとき。`TILT_DIRECTION_ANY` の選択値 `"up"`、`"down"`、`"left"`、`"right"`、`"any"`
