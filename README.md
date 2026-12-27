# Antigravity 模型代号实时监控（macOS）｜ Live Antigravity Model ID Monitor for macOS

> 🌐 **中文 / English** · [Türkçe](README.tr.md)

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
15:23:04  🟢 a82f840d | #19 | Gemini Helium (XHigh) | gemini-4-helium  [一致 / MATCH]
15:23:04  🟡 4581de82 | #0 | Gemini Neon (XHigh) | gemini-4-neon-s  [附加后缀 / SUFFIX: -s]
15:23:04  🚨 deadbeef | #99 | Gemini Neon (XHigh) -> gemini-4-krypton  名称不一致 / MISMATCH
15:23:04  ⚪ deadbeef | #100 | Gemini Carbon (High)  (无内部代号 / NO CODE)
15:23:04  ⚠️ deadbeef | #101 | (无面板名 / NO LABEL) -> gemini-4-krypton
```

黄色和红色结果会请求 macOS 系统通知。同一代号 5 分钟内只弹一次，终端仍逐条显示。通知横幅受系统权限和专注模式影响。

Yellow and red entries trigger a macOS notification request. Each model ID can trigger one notification every five minutes. Terminal still shows every matching record. Notification settings and Focus modes can suppress banners.

**Neon-R 不能直接认定为 Krypton。** 红色只表示记录的代号中含有 `krypton`。如果服务端更换权重却沿用原代号，脚本无法识别。示例中的 Krypton 代号仅用于演示。

**The Neon-R label alone cannot establish that the model is Krypton.** A red alert means the recorded ID contains `krypton`. If the server changes the underlying weights while keeping the same ID, the script cannot detect that change. The Krypton ID above is illustrative.

## 复制这段到终端 ｜ Paste this into Terminal

```sh
/usr/bin/perl -MDBI -MDBD::SQLite -MPOSIX=strftime -MTime::HiRes=stat -MFile::Glob=:bsd_glob <<'PERL'
use strict;
use warnings;
$|=1;

sub check_match {
  my ($label, $m) = @_;
  return ('no_label', '') if $label eq '';
  return ('no_code',  '') if $m eq '';

  my ($base, $tier) = $label =~ /^(.*?)(?:\s*\(([^)]+)\))?\s*\z/;
  my $slug = lc($base // '');
  $slug =~ s/[^a-z0-9]+/-/g;
  $slug =~ s/^-+|-+\z//g;
  return ('mismatch', '') if $slug eq '';

  my $tslug = lc($tier // '');
  $tslug =~ s/[^a-z0-9]+/-/g;
  $tslug =~ s/^-+|-+\z//g;

  my $mnorm = lc($m);
  $mnorm =~ s/[^a-z0-9]+/-/g;
  $mnorm =~ s/^-+|-+\z//g;

  my @roots = ("\Q$slug\E");
  if ($slug =~ /^gemini-([a-z][a-z0-9-]*)\z/) {
    push @roots, "gemini-\\d+(?:-\\d+)?-\Q$1\E";
  }
  elsif ($slug =~ /^(claude-[a-z]+)\z/) {
    push @roots, "\Q$1\E-\\d+(?:-\\d+)*";
  }

  for my $r (@roots) {
    return ('exact', '') if $mnorm =~ /^$r\z/;
    return ('exact', '') if $tslug ne '' && $mnorm =~ /^$r-\Q$tslug\E\z/;
  }

  for my $r (@roots) {
    if ($mnorm =~ /^$r-(.+)\z/) {
      my $ext = $1;
      if ($ext =~ /^(?:r|s|trial)\z/ || ($tslug ne '' && $ext eq "tiered-$tslug")) {
        return ('variant', "-$ext");
      }
      return ('mismatch', '');
    }
  }

  return ('mismatch', '');
}

my (%stamp, %last, %alert, %known_at_start, %seen_db);
my $init = 1;

print "🔍 正在初始化模型监控 / Initializing model monitor...\n";

while (1) {
  for my $app (qw(antigravity antigravity-cli antigravity-ide)) {
    for my $db (bsd_glob("$ENV{HOME}/.gemini/$app/conversations/*.db")) {
      $known_at_start{$db} = 1 if $init;

      my ($id) = $db =~ m{/([^/]+)\.db$};
      my $sig = join ':', map {
        (stat($_))[1,7,9,10]
      } grep { -e } ($db, "$db-wal");

      next if ($stamp{$db} // '') eq $sig;

      my $rows = eval {
        my $dbh = DBI->connect("dbi:SQLite:dbname=$db", "", "", {
          sqlite_open_flags => 1,
          RaiseError        => 1,
          PrintError        => 0
        });
        $dbh->selectall_arrayref(
          "SELECT idx, substr(data, -8192)
           FROM gen_metadata ORDER BY idx"
        );
      };

      next unless $rows;
      $stamp{$db} = $sig;

      my $suppress = $init || (!$seen_db{$db} && $known_at_start{$db});
      $seen_db{$db} = 1;

      for my $row (@$rows) {
        my ($idx, $b) = @$row;
        next unless defined $b;

        my $label = '';
        if ($b =~ /\xaa\x01([\x01-\x7f])([^\x00-\x1f]*)\z/) {
          $label = $2 if length($2) == ord($1);
        }

        my $m = '';
        while ($b =~ /\x9a\x01([\x01-\x7f])/g) {
          my $n = ord($1);
          my $v = substr($b, pos($b), $n);
          next unless length($v) == $n && $v =~ /^[\w.:-]+\z/;
          my $p = pos($b) + $n;

          while ($p + 2 <= length($b) && substr($b, $p, 2) eq "\xa2\x01") {
            $p += 2;
            my $len = 0;
            for my $s (0, 7, 14, 21, 28) {
              last if $p >= length($b);
              my $x = ord substr($b, $p++, 1);
              $len += ($x & 127) << $s;
              last if $x < 128;
            }
            $p += $len;
            last if $p >= length($b);
          }

          $m = $v if $p + 2 <= length($b) && substr($b, $p, 2) eq "\xaa\x01";
        }

        next unless $label ne '' || $m ne '';

        my $key = "$db:$idx";
        my $val = "$label|$m";
        my $old = $last{$key};
        $last{$key} = $val;

        next if $suppress || (defined $old && $old eq $val);

        my ($st, $extra) = check_match($label, $m);
        my $time = strftime("%H:%M:%S", localtime);
        my $sid  = substr($id, 0, 8);

        if ($st eq 'mismatch') {
          print "\033[1;31m$time  🚨 $sid | #$idx | $label -> $m \033[1;37;41m 名称不一致 / MISMATCH \033[0m\n";
        }
        elsif ($st eq 'variant') {
          print "\033[33m$time  🟡 $sid | #$idx | $label | $m  [附加后缀 / SUFFIX: $extra]\033[0m\n";
        }
        elsif ($st eq 'no_code') {
          print "\033[90m$time  ⚪ $sid | #$idx | $label  (无内部代号 / NO CODE)\033[0m\n";
        }
        elsif ($st eq 'no_label') {
          print "\033[33m$time  ⚠️ $sid | #$idx | (无面板名 / NO LABEL) -> $m\033[0m\n";
        }
        else {
          print "\033[32m$time  🟢 $sid | #$idx | $label | $m  [一致 / MATCH]\033[0m\n";
        }

        next unless $st eq 'mismatch';
        my $akey = "$label|$m";
        next if time - ($alert{$akey} // 0) < 300;
        $alert{$akey} = time;

        system 'osascript',
          '-e', 'on run argv',
          '-e', 'display notification (item 1 of argv) with title "Antigravity 模型提醒 / Model Alert" sound name "Glass"',
          '-e', 'end run',
          '--', "$label -> $m | 名称不一致 / MISMATCH";
      }
    }
  }

  if ($init) {
    print "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n";
    print "监控已启动 / Monitor started (每 2 秒检测一次 / polling every 2s, Ctrl+C 停止 / stop)\n";
    print "🟢 一致 / MATCH  |  🟡 附加后缀 / SUFFIX  |  🚨 不一致 / MISMATCH (弹窗通知 / Notify)\n";
    print "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n";
  }

  $init = 0;
  sleep 2;
}
PERL
```

## 数据来源与限制 ｜ Data sources and limitations

脚本在前台运行，以只读方式检查 `~/.gemini/` 下的 Antigravity 桌面版、CLI 和 IDE 会话 SQLite 数据库。它读取 `gen_metadata` 表中每条记录末尾的 8 KiB，解析当前格式的显示名称和模型代号。它不会主动调用模型、上传数据或输出聊天正文。

The script runs in the foreground and opens the Antigravity desktop, CLI, and IDE session databases under `~/.gemini/` in read-only mode. It parses the display name and model ID from the last 8 KiB of each `gen_metadata` record. It makes no model requests, uploads no data, and prints no chat content.

脚本匹配显示名称为 Gemini 4 Neon 或 Krypton 的记录，支持多个思考档位。数据库延迟写入、旧版 `.pb` 文件或客户端更改字段格式都可能造成延迟或漏报。运行环境需要 `/usr/bin/perl`、`DBI` 和 `DBD::SQLite`。若终端提示 `Can't locate`，请检查对应模块是否可用。

The script looks for Gemini 4 Neon or Krypton display names across reasoning levels. Delayed database writes, legacy `.pb` files, or changes to the record format can delay or prevent detection. The script requires `/usr/bin/perl`, `DBI`, and `DBD::SQLite`. If Terminal reports `Can't locate`, check whether the named module is available.
