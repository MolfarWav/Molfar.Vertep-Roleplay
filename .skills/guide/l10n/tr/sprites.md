<!-- source: 11dc6a183199 -->
# Sprite'lar ve sprite pencereleri

Sprite'lar, bir karakterin her duygu için bir tane olan küçük resimleridir; sohbetin üzerinde görünür ve hikâye ilerledikçe değişir. Bu sayfa, birden fazla karakteri aynı anda görmek isteyenler (bir grupta ya da anlatıcı kartıyla) ve görsel roman görünümü kurmak isteyenler için.

## Sprite penceresi nedir

Bir sprite penceresi sohbetin üzerinde süzülür ve **tek bir karakteri** gösterir. Resmi, o karakterin kendi son repliklerinden seçer (bkz. "Duygu nasıl seçilir"; hiçbir model çağrılmaz) ve resim, karakter yeniden konuşana kadar kalır. Karakterlerini replik olarak yazan bir anlatıcı kartı ("Aria: ...") her birine kendi repliklerini verir; düz yazı yazan bir kart ("Aria laughs with joy") ise her birine onları adlandıran cümleleri verir ve bunlar hiçbir duygu göstermediğinde tüm mesaj karar verir. Bir pencereyi istediğin yere sürükle, yeniden boyutlandırmak için alt köşesini sürükle (varsayılan boyuta dönmek için köşeye çift tıkla) ve onu küçük yuvarlak bir çipe katlamak için **×** düğmesine bas; geri getirmek için çipe bas.

Sprite'lar, düzenleyicide bir karta **Look & voice** sekmesinden, **Sprites** bölümünden eklenir. Roleplay settings > Chat behaviour'da tüm pencereleri kapatan bir anahtar ("Character sprites") ve hangi resmin nerede görüneceğine dair iki seçenek vardır.

## Hangi resim nerede görünür

Bir karakterin en fazla üç resim seti olabilir: **Portrait** (baş ve omuzlar), **Waist up** ve **Full body**. Sohbetteki her yer kendi setini gösterir:

- **Beside the text** (bir repliğin solundaki avatar ve telefonda mesaj kutusunun üstündeki küçük yuvarlak resimler): Başka birini seçmediğiniz sürece Portrait.
- **In the windows**: Başka birini seçmediğiniz sürece Waist up.

Her sohbet için Roleplay settings > Chat behaviour'da seçin: "Sprite beside the text" ve "Sprite in the windows". Tek bir sohbet için bir sprite penceresinin dişlisinden, "Which picture goes where, in this chat" altından seçin; "As in Settings" geri döner. Seçilen seti olmayan bir karakter, sahip olduğu en yakın olanı gösterir. Dişli, sprite'ların henüz görünümlerini söylemediğini söylüyorsa, kartın Sprites bölümünü açın ve resimlerinin görünümünü ayarlayın.

## Duygu nasıl seçilir

Uygulama, repliğin karakterin kendine ait olan bölümünü İngilizce, Ukraynaca ve Rusça olarak duygular ve jestler için okur ("she smirked", "he yawned", "her cheeks flushed"). Bir repliğin sonu başlangıcından daha ağır basar, anlatılan şey yüksek sesle söylenenden daha ağır basar ve "not angry" kızgın sayılmaz.

Dashboard açıkken, o karakter için okuduğu ruh hali de sayılır. Metnin kendisi hiçbir duygu göstermediğinde o karar verir; metindeki güçlü bir duygu önce gelir. Bu hiçbir model çağrısı eklemez.

Küçük bir set yeterlidir. On iki yüzle (calm, smile, shy, sad, angry, surprised, laugh, sleepy, smirk, love, scared, disgust) uygulamanın bildiği her duygu en yakın yüzü gösterir. Duygusuz bir replik kartın varsayılan ifadesini gösterir, sonra sakin ya da nötr yüzü, sonra neşeli birini, sonra ilk resmi. Dosya adları Ukraynaca ya da Rusça da olabilir.

## Bütün bir klasör ekleme

Kartın Sprites bölümünde, **Add a folder** (ya da panelin üzerine bir klasör bırakın) içindeki her resmi alır. Dosya adları duyguyu söyler ve klasör adları da okunur: `portrait`, `avatars`, `bust`, `waist-up` ya da `full` görünümü söyler, başka bir klasör ise bir kıyafettir. Bir pencere, herhangi bir şey saklanmadan önce her dosyanın nasıl anlaşıldığını gösterir.

## Tek pencere ya da birkaç pencere

Yeni bir sohbette her zamanki gibi **konuşanı** izleyen tek bir pencere vardır. **Sprite windows** menüsünü açmak için bir pencerenin üzerindeki dişliye bas:

- **Add window** (en fazla 8). Yeni bir pencere "Next in the scene" gösterir.
- **Shows**, pencere başına: "Whoever speaks", "Next in the scene" ya da adı seçilmiş tek bir karakter (grubun bir üyesi veya bir anlatıcı kartının tek bir sesi).
- **Transparent background**, pencere başına: çerçeve ve arka plan yok, yalnızca resim. Tıklamalar resmin içinden geçip sohbet metnine ulaşır, bu yüzden böyle bir pencere sol üst köşesindeki küçük tutamaçla taşınır.
- **Visible part**: yüzde 35'ten yüzde 100'e bir kaydırıcı (varsayılan yüzde 100). Yüzde 100'den azı, her resmin yalnızca üst kısmını gösterir; böylece bacaklar kesilir (belden yukarısı, ya da yüzde 40'ta bir büst). Pencerenin yüksekliği o zaman görünen kısım kadar olur ve resim bunun için daha büyük çizilir. Metnin altındaki şeritle birlikte bu, görsel roman görünümünü verir ve sohbete yüksekliğinin neredeyse tamamını bırakır.
- **Windows are**: "In front of the text" (varsayılan), "Behind the text" (sohbet metni resimlerin üzerine çizilir, resimler onun altında kalır; okunabilir kalması için her mesaja sayfa renginde bir zemin eklenir ve **Text backing** kaydırıcısı bunun gücünü yüzde 0'dan yüzde 100'e ayarlar, varsayılan yüzde 55; bir pencerenin düğmeleri sönükleşir ve pencere tutamacından taşınır) ya da "In a strip under the text" (sohbet, metninin altında pencereler için bir şerit ayırır, böylece hiçbir metin bir resmin altında kalmaz; pencereler o zaman altta durur ve yalnızca yana kayar, şeridin yüksekliği en uzun pencere kadardır). Telefon önde ve arkada sunar; şerit tabletler ve bilgisayarlar içindir.
- **Arrange**: "Row at the bottom" (görsel roman görünümü) ya da "Grid". Yalnızca pencereleri yerleştirirler; sonrasında onları kendin sürüklersin.
- **Hide empty windows**.
- **Back to one window**.

Yerleşim **sohbet başına, bu tarayıcıda** kaydedilir. Başka bir cihaza geçmez.

## "Sahnede" kim var

"Next in the scene" pencereleri, konuşan dışındaki sahne kişilerini gösterir ve bir karakter, kaldığı sürece **penceresini korur**: başkası konuştuğunda kimse başka bir pencereye atlamaz. Bir karakter sahneden ayrılınca penceresi boşalır ("Nobody here") ya da "Hide empty windows" açıksa kaybolur ve gelen sonraki kişi boş bir pencereyi alır.

Pano hikâyeyi okuduysa sahne, Pano'nun "Present" listesidir ([[dashboard]] sayfasına bak). Pano yoksa sahne, son altı mesajda konuşanlardan oluşur.

## Kıyafetler

Birden fazla kıyafeti olan bir karakterin penceresinde küçük bir kıyafet anahtarı bulunur. Seçim sohbet için saklanır ve bir grubun her üyesi için ayrıdır.

## Telefonda

Telefon **tek pencere** gösterir ve her şey, nereye kadar büyürse büyüsün, mesaj kutusunun üzerinde kalır:

- **Resim dokunuşları geçirir.** Üzerinde kaydırma yapmak sohbeti kaydırır. Pencere sol üst köşesindeki tutamaçla taşınır ve dişli (ayarlar), **×** (katla) ve köşe (yeniden boyutlandır) her zaman görünür. Pencere tamamen ekranda ve mesaj kutusunun üzerinde kalır; sığmazsa daha aşağı iner.
- **Mesaj kutusunun üzerindeki satırda** **Auto** ve sahnedeki herkes küçük yuvarlak resimler olarak bulunur. Penceredeki karakterin bir halkası vardır. Başka birine dokunarak onu orada göster: resmindeki bir raptiye, pencerenin onda kaldığı anlamına gelir. Raptiyeli olana ya da **Auto**'ya dokun, pencere yeniden konuşanı izler.
- **Sen yazarken**, pencere ve satır kenara çekilir; mesaj kutusu boşaldığında ya da oradan ayrıldığında geri gelir.
- Katlanmış bir pencere küçük yuvarlak bir çiptir: ona dokun, pencere çipin olduğu yerde açılır ve ekrana geri çekilir.
- **Üzerinde hâlâ okuyabildiğin büyük bir resim.** Dişli menüsünde **Windows are** ayarını "Behind the text" yap: sohbet metni, her mesajın altında bir zeminle (**Text backing** kaydırıcısı) resmin üzerine çizilir, böylece pencerenin köşesini sürükleyip sohbet kadar uzun yapabilir ve okumaya devam edebilirsin. Metnin altındaki şerit telefonda sunulmaz.

Saydam pencereler, yerleştirme ve ek pencereler tabletler ve bilgisayarlar içindir.

## Ne yapmaz

Hiçbir şey çizmez ve hikâyeyi bir modelle okumaz: sprite'ı olmayan bir karakterin penceresi yoktur, hiç konuşmamış bir karakter ise varsayılan resmini gösterir. Sprite'ı olmayan bir grup üyesi atlanır.
