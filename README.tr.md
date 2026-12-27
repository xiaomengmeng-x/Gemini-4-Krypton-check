# Antigravity Model Kimliği Canlı İzleyici (macOS)

> 🌐 [中文 / English](README.md) · **Türkçe**

Gemini 4 Neon (Extra) seçtiğinizde Antigravity'nin bu çağrıda standart Neon, Neon-R ya da başka bir model kimliği kaydedip kaydetmediğini nasıl anlarsınız? Aşağıdaki betiği Terminal'e yapıştırın; her yeni üretim kaydı oluştuğunda oturum kimliğini, kayıt numarasını ve model kimliğini görün. **Standart Neon çağrıları da gösterilir.**

## Hızlı Başlangıç

1. Mac'inizde **Terminal** uygulamasını açın. Aşağıdaki kod bloğunun tamamını `/usr/bin/perl` satırından en sondaki `PERL` satırına kadar kopyalayın, yapıştırıp **Return** tuşuna basın. Dosya kaydetmeden çalıştırabilirsiniz.
2. Antigravity'de Neon'u kullanmadan önce terminalde **“İzleme başlatıldı”** mesajını bekleyin. Betik her 2 saniyede bir kontrol eder ve başlangıçtaki mevcut kayıtları atlar.
3. Durdurmak için **Ctrl+C** tuşlarına basın veya terminal penceresini kapatın. Yeniden başlatmak için betiği tekrar yapıştırın.

## Çıktıyı Okuma

Aşağıdaki örnek simüle edilmiş veriler içerir. Aynı oturum kimliğine sahip satırlar aynı konuşmaya aittir. `#` işaretinden sonraki sayı bir üretim kaydını belirtir. Tek bir konuşmada birden fazla kayıt bulunabilir.

```text
15:23:04  🟢 a82f840d | #19 | Gemini Helium (XHigh) | gemini-4-helium  [EŞLEŞME]
15:23:04  🟡 4581de82 | #0 | Gemini Neon (XHigh) | gemini-4-neon-s  [EK SON EK: -s]
15:23:04  🚨 deadbeef | #99 | Gemini Neon (XHigh) -> gemini-4-krypton  UYUŞMAZLIK
15:23:04  ⚪ deadbeef | #100 | Gemini Carbon (High)  (KOD YOK)
15:23:04  ⚠️ deadbeef | #101 | (ETİKET YOK) -> gemini-4-krypton
```

Sarı ve kırmızı kayıtlar macOS sistem bildirimi tetikler. Her model kimliği 5 dakikada bir bildirim gönderebilir. Terminal ise eşleşen tüm kayıtları göstermeye devam eder. Bildirim ayarları ve Odak modları başlıkları gizleyebilir.

**Tek başına Neon-R etiketi modelin Krypton olduğunu kanıtlamaz.** Kırmızı uyarı, kaydedilen kimliğin `krypton` içerdiği anlamına gelir. Sunucu aynı kimliği koruyup arka plandaki ağırlıkları değiştirirse betik bu değişikliği algılayamaz. Yukarıdaki Krypton kimliği yalnızca örnek amaçlıdır.

## Bunu Terminal'e Yapıştırın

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

print "🔍 Model izleyici başlatılıyor...\n";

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
          print "\033[1;31m$time  🚨 $sid | #$idx | $label -> $m \033[1;37;41m UYUŞMAZLIK \033[0m\n";
        }
        elsif ($st eq 'variant') {
          print "\033[33m$time  🟡 $sid | #$idx | $label | $m  [EK SON EK: $extra]\033[0m\n";
        }
        elsif ($st eq 'no_code') {
          print "\033[90m$time  ⚪ $sid | #$idx | $label  (KOD YOK)\033[0m\n";
        }
        elsif ($st eq 'no_label') {
          print "\033[33m$time  ⚠️ $sid | #$idx | (ETİKET YOK) -> $m\033[0m\n";
        }
        else {
          print "\033[32m$time  🟢 $sid | #$idx | $label | $m  [EŞLEŞME]\033[0m\n";
        }

        next unless $st eq 'mismatch';
        my $akey = "$label|$m";
        next if time - ($alert{$akey} // 0) < 300;
        $alert{$akey} = time;

        system 'osascript',
          '-e', 'on run argv',
          '-e', 'display notification (item 1 of argv) with title "Antigravity Model Uyarısı" sound name "Glass"',
          '-e', 'end run',
          '--', "$label -> $m | UYUŞMAZLIK";
      }
    }
  }

  if ($init) {
    print "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n";
    print "İzleme başlatıldı (her 2 sn'de bir kontrol, durdurmak için Ctrl+C)\n";
    print "🟢 EŞLEŞME  |  🟡 EK SON EK  |  🚨 UYUŞMAZLIK (Bildirim)\n";
    print "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n";
  }

  $init = 0;
  sleep 2;
}
PERL
```

## Veri Kaynakları ve Sınırlamalar

Betik ön planda çalışır ve `~/.gemini/` altındaki Antigravity masaüstü, CLI ve IDE oturum SQLite veritabanlarını salt okunur modda açar. Her `gen_metadata` kaydının son 8 KiB'lık bölümünden görünen ad ile model kimliğini ayrıştırır. Model isteği yapmaz, veri yüklemez ve sohbet içeriğini yazdırmaz.

Betik, farklı akıl yürütme seviyelerinde Gemini 4 Neon veya Krypton görünen adlarını arar. Gecikmeli veritabanı yazımları, eski `.pb` dosyaları veya kayıt biçimindeki değişiklikler algılamayı geciktirebilir ya da engelleyebilir. Betik `/usr/bin/perl`, `DBI` ve `DBD::SQLite` gerektirir. Terminal `Can't locate` hatası verirse adı geçen modülün kurulu olup olmadığını kontrol edin.
