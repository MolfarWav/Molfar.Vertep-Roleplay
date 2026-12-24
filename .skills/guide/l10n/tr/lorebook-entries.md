<!-- source: d4d3ff4bfd39 -->
# Lorebook girdisi ayarları

Bir lorebook girdisinin ve kitabının her ayarı, düzenleyicideki sırayla ve varsayılan değeriyle. Bir girdi çok sık, çok seyrek ya da yanlış yerde tetiklendiğinde kullanın; [[lorebooks]] bütünü açıklar.

Bir kitabın **Entries** sekmesinde bir girdi açın ("Add entry" yeni bir tane oluşturur); değişiklikler siz alttaki **Save changes** düğmesine basana kadar taslakta bekler (bkz. [[lorebooks]]); listede kehribar rengi bir nokta değişen bir girdiyi işaretler. Listede simge bir girdinin neyle tetiklendiğini söyler: bir şimşek (her zaman açık), bir mesaj (anıldığında), bir beyin (anlam yoluyla), kırmızı bir işaret (anahtarı olmayan anahtarlı bir girdi, asla tetiklenmez; **Needs attention** çipi yalnızca bunları gösterir). Başlığın altındaki satır anahtarlarını adlandırır. **Select several** birçok girdiyi aynı anda değiştirir.

## Girdinin üst kısmı

- **Title** (gönderilmez) ve bir açma/kapama anahtarı.
- "More": "Copy to book", "Duplicate", "Delete entry".
- **Content**: gönderilen metin, token sayısıyla birlikte. Kısa, somut, tek konu.
- **When it appears**: "Always on" (her yanıt; bunları az ve kısa tutun), "When mentioned" (varsayılan: sohbette bir anahtar olduğunda) ya da "By meaning" (yakın tarihli sohbet anlamca yakın olduğunda; bkz. [[memory]]).
- **Keys**: bir kelime yazın, sonra Enter ya da virgül; Ukraynaca ya da Rusça bir kelimenin tek bir temel biçimi yeterlidir. **regex keys** her anahtarı bir düzenli ifade yapar (`/pattern/` olarak yazılmış bir anahtar zaten öyledir). Anahtarı olmayan bir "When mentioned" girdisi asla tetiklenmez.
- **Folder**: yalnızca listeyi düzenler, girdinin ne zaman tetiklendiğini asla değiştirmez ([[memory]]).

## Nereye gider

- **Position** (varsayılan "After character"): "Before character", "After character", "Before examples", "After examples", "Top of author's note", "Bottom of author's note", "In chat at depth". Yazar notu yoksa iki not konumu 4 derinliğe girer. Preset'te karakterin lore'u için bir yer yoksa bu girdiler sistem bloğunun sonuna katılır.
- **Role** ve **Depth**, yalnızca "In chat at depth" için: system (varsayılan), user ya da assistant; derinlik varsayılan olarak 4, sondan itibaren mesaj olarak sayılır (0 = en yeninin ardından).
- **Order** (100): daha yüksek olan kendi yerinde daha sonra gelir ve bütçeyi kazanır.
- **Ignore budget** (kapalı): her zaman eklenir; yine de yer kaplar.

## Yalnızca şu durumda…

- Bir **Logic** ile **Secondary keys**: "and any of" (biri bulunmalı, varsayılan), "and all of", "but none of", "but not all of" (yalnızca hepsi bulunduğunda başarısız olur). Önce ana anahtarlar eşleşmelidir. "By meaning" ile gelen bir girdinin yine de ikincil anahtarlarına ihtiyacı vardır.
- **Add condition**: dört bloğa kadar daha, toplamda beş, her birinin kendi kuralı var. Hepsi sağlanmalıdır. Örnek: anahtarlar *kale*, "but none of" *harabeler*.
- **Chance** (100): tetiklenmesi gerektiğinde tetiklenme şansı; yanıt başına bir kez zar atılır.
- **Only these speakers**: yalnızca seçilen bir karakter yanıtı konuştuğunda tetiklenir; **Exclude them instead** "onlar için asla" demektir.
- **Only speakers with these tags**: aynısı, kart etiketlerine göre.
- **Only for these kinds of reply**: normal, continue, impersonate, swipe, regenerate, quiet (arka plan istekleri). Hiçbiri işaretli değilse hepsi demektir. Bir yanıtın yeni bir sürümü hem swipe hem regenerate sayılır.

## Yalnızca bu sahnede

**Place**, **Who is there**, **Time of day** ve **Weather**, Dashboard'un onları en son okuduğu hâliyle ([[memory]]).

## Sır

**Not everyone knows this**, **Who knows from the start**, **What the others see**, **They learn it when they hear** ve **Or they learn it when this happens**, ya da **Start from a hidden trait** ([[memory]]).

## Ne kadar kalır

Sohbetin mesajlarıyla sayılır.

- **Stays on once it has fired** (kapalı): anahtarları bu sohbette bir kez eşleştikten sonra girdi, sohbetin geri kalanı boyunca tetiklenmeye devam eder. Anahtar gerektirir. O mesajı kesmek ya da swipe ile değiştirmek bunu bitirir. Şansı ve cooldown'u atlar, delay'i atlamaz.
- **Sticky** (0): tetiklendikten sonra bu kadar mesaj boyunca, yeni bir şans zarı olmadan açık kalır.
- **Cooldown** (0): tetiklendikten sonra girdi, yeniden tetiklenebilmeden önce bu kadar mesaj bekler; Sticky varsa bekleme, sticky süresi bittiğinde başlar. Senin mesajın ve yanıt iki mesajdır, bu yüzden Cooldown 3 bir sonraki yanıtı atlar. Aynı yanıtın swipe ya da regenerate edilmesi yeniden tetiklenme sayılmaz. Örnek: Sticky 3, Cooldown 5 bir sahnenin havasını üç mesaj boyunca tutar, sonra beş mesaj dinlenir.
- **Delay** (0): sohbette bu kadar mesaj olana kadar tetiklenmez.

## Gruplar ve zincirler

- **Group name**: bir gruptan tur başına yalnızca bir girdi tetiklenir. Virgüller bir girdiyi birkaç gruba koyar.
- **Weight** (100): kazanan, bu ağırlıkla rastgele çekilir.
- **Group scoring** ("Book default", "On", "Off"): anahtarları en çok eşleşen üyeler çekilişte kalır.
- **Prioritize in group**: çekilişe karşı kazanır; birkaçı arasında en düşük Order. Hâlâ sticky olan ya da açık kalan bir üye hepsini yener.
- **Not triggered by other entries**: özyineleme onu tetikleyemez.
- **Does not trigger others**: metni daha fazla anahtar için taranmaz.
- **Waits for recursion level** (0 = kapalı): yalnızca özyinelemenin o turundan itibaren tetiklenir.

## Anahtarları nasıl eşleşir

İlk üçü: "Book default", "On" ya da "Off".

- **Case sensitive**: anahtar tam yazıldığı gibi geçmelidir: kelime biçimleri, diğer alfabe ya da tam kelime kontrolü yoktur. Regex anahtarları bunu yok sayar: büyük harfe hiç bakmazlar.
- **Whole words**: anahtar daha uzun bir kelimenin parçasıyla değil, tam bir kelimeyle eşleşir.
- **Word forms**: Ukraynaca ve Rusça anahtarlar her biçimle eşleşir; dört harf ya da daha uzun, büyük harfle yazılmış bir ad diğer alfabede de eşleşir.
- **Scan depth** (0 = kitabınki): bu girdinin kaç yeni mesajı okuduğu.
- **Also scan**: açıklama, kişilik, senaryo (konuşan kartın) ve persona.
- **Automation id**: SillyTavern kitapları için saklanır; Roleplay onu çalıştırmaz.

## Kitabın Rules sekmesi

### Neyi okur

- **Scan depth** (4): en yeni mesajlardan kaçının arandığı.
- **Include names** (açık): tarama "Ad: metin" okur, böylece bir ad anahtar olabilir.
- **Whole words** (açık), **Word forms** (açık), **Case sensitive** (kapalı): girdileri için varsayılanlar.
- "If too few entries fire": **Min activations** (0 = kapalı) bu kadar girdi tetiklenene kadar sohbette daha derine okur; **Min activations max depth** (0 = bütün sohbet) ne kadar derine gideceğini sınırlar.

### Ne kadarı sığar

- **Context %** (25): alan, modelin bağlamının dörtte birinden, yanıt uzunluğu çıkarılarak başlar. Daha yüksek bir sayı onu büyütür; daha düşük bir sayı küçültmez.
- **Budget cap** (0 = yok): karakter cinsinden kesin bir sınır (token başına yaklaşık dört).
- **Overflow alert**: korunur ama henüz uyarı göstermez; What fired bütçenin neyi kestiğini listeler.

### Sıra ve zincirler

- **Insertion strategy**: "Character first" (varsayılan: sohbetin kartlarının kitapları önce yer alır ve önce gelir), "Global first" ya da "Evenly" (yalnızca Order sayılır).
- **Group scoring** (kapalı): girdileri için varsayılan.
- **Recursive scan** (açık): tetiklenen girdilerin metninde daha fazla anahtar aranır.
- **Max recursion** (2): ilki dahil toplam tarama turu; yani 2, girdilerin girdileri bir kez tetiklemesine izin verir; 0, 3 demektir.

### Sarmalayıcı metin

- **Format template** (boş: girdiler olduğu gibi girer): kitabın her girdisini sarar; `{{original}}` girdinin metnini işaretler. "Use default" `[Relevant lore: {{original}}]` ayarlar.

"By meaning" sınırlarının (kaç tane, ne kadar yakın) burada bir denetimi yoktur; bkz. [[memory]].
