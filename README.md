# Antigravity 模型代号实时监控（macOS）｜ Live Antigravity Model ID Monitor for macOS

选了 Gemini 4 Neon（Extra），怎么知道这次调用记录的是普通 Neon、Neon-R，还是别的代号？把下方脚本粘贴到终端，每次出现新的生成记录时，就能看到会话编号、调用序号和模型代号。**普通 Neon 也会显示。**

Which model ID did Antigravity record when you selected Gemini 4 Neon (Extra)? Paste the script into Terminal to see the session ID, record number, and model ID for each new generation, **including standard Neon calls**.

## 怎么用 ｜ Quick start

1. 打开 Mac 的「终端」，复制下方完整代码块，从 `/usr/bin/perl` 到最后一行 `PERL`，一次粘贴并回车。无需保存脚本文件。
2. 等终端出现「监控中」，再回到 Antigravity 使用 Neon。脚本每 2 秒检查一次，启动前的记录不会刷屏。
3. 按 **Ctrl+C** 或关闭该终端窗口即可停止。下次使用时重新粘贴运行。

1. Open Terminal on your Mac. Copy the entire script below, from `/usr/bin/perl` through the final `PERL` line. Paste it and press Return. You can run it without saving a file.
2. Wait for “Monitoring” before using Neon in Antigravity. The script checks every two seconds and skips existing records at startup.
3. Press **Ctrl+C** or close the terminal window to stop. Paste the script again to restart.

## 怎么看结果 ｜ Reading the output

以下是模拟输出。相同的会话编号表示同一段对话，`#` 后面是生成记录序号。一个会话可能出现多条记录。

The sample below uses simulated data. Entries with the same session ID belong to one conversation. The number after `#` identifies a generation record. A conversation can have several records.

```text
21:45:01 🟢 会话/Session 8c42fa21 #51 | gemini-4-neon | 未检测到 Krypton 代号 / No Krypton ID detected
21:45:08 🟡 会话/Session 8c42fa21 #52 | gemini-4-neon-r | 发现其他代号，未检测到 Krypton / Other ID detected, no Krypton match
21:45:15 🚨 会话/Session 91bc0234 #0 | gemini-4-krypton | 检测到 Krypton 代号 / Krypton ID detected
21:45:20 ⚪ 会话/Session 91bc0234 #1 | 未知/Unknown | 缺少代号，暂时无法判断 / Model ID unavailable
```

黄色和红色结果会请求 macOS 系统通知。同一代号 5 分钟内只弹一次，终端仍逐条显示。通知横幅受系统权限和专注模式影响。

Yellow and red entries trigger a macOS notification request. Each model ID can trigger one notification every five minutes. Terminal still shows every matching record. Notification settings and Focus modes can suppress banners.

**Neon-R 不能直接认定为 Krypton。** 红色只表示记录的代号中含有 `krypton`。如果服务端更换权重却沿用原代号，脚本无法识别。示例中的 Krypton 代号仅用于演示。

**The Neon-R label alone cannot establish that the model is Krypton.** A red alert means the recorded ID contains `krypton`. If the server changes the underlying weights while keeping the same ID, the script cannot detect that change. The Krypton ID above is illustrative.

## 复制这段到终端 ｜ Paste this into Terminal

```sh
/usr/bin/perl -MDBI -MDBD::SQLite -MPOSIX=strftime -MTime::HiRes=stat <<'PERL'
use strict;
use warnings;
$|=1;
my (%stamp,%last,%alert,%failed);
my $init=1;
print "正在读取历史记录… / Reading existing records…\n";
while (1) {
  for my $app (qw(antigravity antigravity-cli antigravity-ide)) {
    for my $db (glob "$ENV{HOME}/.gemini/$app/conversations/*.db") {
      my ($id)=$db=~m{/([^/]+)\.db$};
      my $sig=join ':',map { (stat($_))[1,7,9,10] } grep {-e} ($db,"$db-wal");
      next if ($stamp{$db}//'') eq $sig;
      my $rows=eval {
        my $dbh=DBI->connect("dbi:SQLite:dbname=$db","","",{
          sqlite_open_flags=>1,RaiseError=>1,PrintError=>0
        });
        $dbh->selectall_arrayref("SELECT idx,substr(data,-8192)
          FROM gen_metadata ORDER BY idx")
      };
      unless ($rows) {
        warn "有会话暂时无法读取，稍后重试。 / Could not read a session. Retrying shortly.\n" unless $failed{$db}++;
        next;
      }
      delete $failed{$db};
      $stamp{$db}=$sig;
      for my $row (@$rows) {
        my ($idx,$b)=@$row;
        next unless $b=~/\xaa\x01.Gemini 4 (?:Neon|Krypton)[^\x00-\x1f]*\z/is;
        my $m='';
        while ($b=~/\x9a\x01([\x01-\x7f])/g) {
          my $n=ord($1);
          my $v=substr($b,pos($b),$n);
          next unless $v=~/^[\w.:-]+\z/;
          my $p=pos($b)+$n;
          while (substr($b,$p,2) eq "\xa2\x01") {
            $p+=2;
            my $len=0;
            for my $s (0,7,14) {
              my $x=ord substr($b,$p++,1);
              $len+=($x&127)<<$s;
              last if $x<128;
            }
            $p+=$len;
            last if $p>=length $b;
          }
          $m=$v if $p<length($b) && substr($b,$p,2) eq "\xaa\x01";
        }
        my $key="$db:$idx";
        my $old=$last{$key};
        $last{$key}=$m;
        next if $init || (defined $old && $old eq $m);
        my ($icon,$msg)=!$m ? ("⚪","缺少代号，暂时无法判断 / Model ID unavailable") :
          $m=~/krypton/i ? ("🚨","检测到 Krypton 代号 / Krypton ID detected") :
          $m eq 'gemini-4-neon' ? ("🟢","未检测到 Krypton 代号 / No Krypton ID detected") :
          ("🟡","发现其他代号，未检测到 Krypton / Other ID detected, no Krypton match");
        print strftime("%H:%M:%S",localtime)," $icon 会话/Session ",
          substr($id,0,8)," #$idx | ",($m||"未知/Unknown")," | $msg\n";
        next if !$m || $m eq 'gemini-4-neon';
        next if time-($alert{$m}//0)<300;
        $alert{$m}=time;
        system 'osascript','-e','on run argv','-e',
          'display notification (item 1 of argv) with title "Antigravity" sound name "Glass"',
          '-e','end run','--',"$m · $msg";
      }
    }
  }
  print "监控中，按 Ctrl+C 或关闭终端停止。 / Monitoring. Press Ctrl+C or close Terminal to stop.\n" if $init;
  $init=0;
  sleep 2;
}
PERL
```

## 数据来源与限制 ｜ Data sources and limitations

脚本在前台运行，以只读方式检查 `~/.gemini/` 下的 Antigravity 桌面版、CLI 和 IDE 会话 SQLite 数据库。它读取 `gen_metadata` 表中每条记录末尾的 8 KiB，解析当前格式的显示名称和模型代号。它不会主动调用模型、上传数据或输出聊天正文。

The script runs in the foreground and opens the Antigravity desktop, CLI, and IDE session databases under `~/.gemini/` in read-only mode. It parses the display name and model ID from the last 8 KiB of each `gen_metadata` record. It makes no model requests, uploads no data, and prints no chat content.

脚本匹配显示名称为 Gemini 4 Neon 或 Krypton 的记录，支持多个思考档位。数据库延迟写入、旧版 `.pb` 文件或客户端更改字段格式都可能造成延迟或漏报。运行环境需要 `/usr/bin/perl`、`DBI` 和 `DBD::SQLite`。若终端提示 `Can't locate`，请检查对应模块是否可用。

The script looks for Gemini 4 Neon or Krypton display names across reasoning levels. Delayed database writes, legacy `.pb` files, or changes to the record format can delay or prevent detection. The script requires `/usr/bin/perl`, `DBI`, and `DBD::SQLite`. If Terminal reports `Can't locate`, check whether the named module is available.
