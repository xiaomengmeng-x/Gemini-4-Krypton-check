/usr/bin/perl -MDBI -MDBD::SQLite -MPOSIX=strftime -MTime::HiRes=stat <<'PERL'
use strict;
use warnings;
$|=1;

my (%stamp,%last,%alert);
my $init=1;

print "🔍 正在初始化模型监控...\n";

while (1) {
  for my $app (qw(antigravity antigravity-cli antigravity-ide)) {
    for my $db (glob "$ENV{HOME}/.gemini/$app/conversations/*.db") {

      my ($id)=$db=~m{/([^/]+)\.db$};
      my $sig=join ':',map {
        (stat($_))[1,7,9,10]
      } grep {-e} ($db,"$db-wal");

      next if ($stamp{$db}//'') eq $sig;

      my $rows=eval {
        my $dbh=DBI->connect("dbi:SQLite:dbname=$db","","",{
          sqlite_open_flags=>1,
          RaiseError=>1,
          PrintError=>0
        });
        $dbh->selectall_arrayref(
          "SELECT idx,substr(data,-8192)
           FROM gen_metadata ORDER BY idx"
        )
      };

      next unless $rows;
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

          $m=$v if $p<length($b)
            && substr($b,$p,2) eq "\xaa\x01";
        }

        my $key="$db:$idx";
        my $old=$last{$key};
        $last{$key}=$m;

        next if $init || (defined $old && $old eq $m);

        my $time=strftime("%H:%M:%S",localtime);
        my $sid=substr($id,0,8);
        my ($icon,$msg,$color);

        if (!$m) {
          $icon="⚪";
          $msg="暂时无法判断";
          $color=37;
        }
        elsif ($m=~/krypton/i) {
          $icon="🚨";
          $msg="检测到 Krypton 代号！";
          $color=31;
        }
        elsif ($m eq 'gemini-4-neon') {
          $icon="🟢";
          $msg="未检测到 Krypton";
          $color=32;
        }
        else {
          $icon="🟡";
          $msg="发现其他代号，未检测到 Krypton";
          $color=33;
        }

        print "\033[${color}m";
        print "$time  $icon 检测到会话 $sid";
        print " | #$idx | $m | $msg";
        print "\033[0m\n";

        next if !$m || $m eq 'gemini-4-neon';
        next if time-($alert{$m}//0)<300;

        $alert{$m}=time;

        system 'osascript',
          '-e','on run argv',
          '-e','display notification (item 1 of argv) with title "Antigravity 模型提醒" sound name "Glass"',
          '-e','end run',
          '--',"$m · $msg";
      }
    }
  }

  if ($init) {
    print "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n";
    print "🟢 监控已启动，等待模型调用...\n";
    print "🔄 每 2 秒检测一次\n";
    print "🟢 普通 Neon\n";
    print "🟡 其他模型代号\n";
    print "🚨 Krypton 代号\n";
    print "按 Ctrl+C 或关闭终端停止\n";
    print "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n";
  }

  $init=0;
  sleep 2;
}
PERL
