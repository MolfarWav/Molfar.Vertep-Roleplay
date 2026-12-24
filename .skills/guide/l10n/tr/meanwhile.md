<!-- source: c09bca66bc64 -->
# Bu arada: ekran dışındaki hayat

Meanwhile, sahnede olmayan kişilerin hikâye devam ederken bir şeyler yapmasını sağlar: Bram limanda bir at satar, Ada defteri saklar, bir cephe hedefine bir adım daha yaklaşır. Bu bir test sürümüdür, varsayılan olarak kapalıdır.

## Nerede

Sohbette: başlıktaki **Tools**, ardından **Meanwhile** (yanındaki yıldız onu başlığa sabitler). Telefonda: **Menu**, ardından **Meanwhile** kutucuğu. Pembe bir nokta, bir haberin bir sonraki yanıta girdiğini ya da sizin onayınızı beklediğini gösterir.

Dashboard'da da vardır: açık Dashboard'da bir **Meanwhile** bloğu ve **Quests** sekmesinin son kutusu. Açık Dashboard'da **Side panel**'de bir **Meanwhile** çipi vardır: basın ve blok sohbetin yanına sabitlenir, tekrar basın ve gider (başlangıçta sabitlenmemiştir). Telefonda, Dashboard'ın sohbetin üzerindeki çubuğu haber yoldayken küçük bir kum saati gösterir. World DM'in sayfasında ve sohbetin World sayfasında aynı pencereyi açan bir kutucuk vardır.

## Açmak

Pencereyi açın ve "Let people off screen act" seçeneğini açın. Bu anahtar tüm sohbetler için geçerlidir. **Dashboard**'ın açık olmasına ihtiyaç duyar, çünkü Meanwhile sahneleri oradan okur, ve harekete geçecek birine ihtiyaç duyar: sahnede olmayan bir karakter kartı ya da World DM'nin defterindeki bir kişi.

## Ne zaman çalışır

Bir geçiş, en az iki yeni yanıt geldikten sonra ve ya yeni bir sahne başladığında ya da hikâye saati altı saat ilerlediğinde bir yanıttan sonra çalışır. Yalnızca birkaç dakika sonra başlayan yeni bir sahne, son geçişten bu yana yaklaşık bir saatlik hikâye geçene dek bekler: ekran dışında kimse bir şey yapmaya vakit bulamamıştır. Saat hiç zaman göstermediğinde ya da 24 yanıt boyunca neredeyse kımıldamadığında, sahne yine de sayılır. Bir geçiş, bir model çağrısıdır. Kendi modelinizi ayarladıysanız (penceredeki **Settings**, **Meanwhile model**) onu kullanır, aksi halde World DM'nin, Dashboard sensörünün, Library'nin, sohbetin, uygulamanın modelini kullanır. Pencere hangisini kullandığını söyler. "Run a pass now" hemen bir geçiş çalıştırır.

Bir geçiş en fazla üç küçük olay ister. Hikâyenin gününü ve saatini, sahnenin son satırlarını, en yeni bölümü, Dashboard'un açık ipliklerini, cepheleri ve her kişi için World DM'in onu en son nerede bıraktığını, ne istediğini, en yakın bağlarını ve daha önceki bir olayın onu nereye götürdüğünü okur; böylece bir olay, bırakıldığı anı yeniden oynatmak yerine onu ileriye taşır. Uygulama her birini kontrol eder: kişiler sohbetin tanıdığı kişiler olmalı, asla sizin karakteriniz ve asla sahnede olan biri olmamalı, ve etkiler kısa bir listeden gelmelidir. Adı sizin karakterinizin başka bir yazımışa benzeyen biri (adınızın başına bir soyadı eklenmiş hali, onun bir kısaltması) de hareket etmez ve günlük onu adıyla söyler. Bir olay ayrıca hikâyenin alfabesiyle yazılmış olmalı ve sizin karakterinizin ya da sahnede olan birinin ne yaptığını söylememelidir. Kontrolden geçemeyen bir olay tamamen düşürülür ve günlük nedeni söyler. Aynı kişi hakkındaki daha önceki bir olayın söylediğini yeniden söyleyen bir olay da düşürülür ("repeats an earlier event"). Bir model hiçbir şey yanıtlamazsa veya yanıtının ortasında durursa, geçiş daha fazla alanla bir kez daha dener; başarısız olan bir geçiş on dakika bekler.

## Pencerenin gösterdikleri

- **What this window shows**: Nothing (yalnızca bir şey olduğunu), Hints (kim ve nerede) veya Everything. Varsayılan Hints'tir, böylece hikâye sizin için bozulmaz.
- **Now**: yolda olan haber, ardından **Off screen so far**, olaylar, o ayarın izin verdiği ölçüde. Birine basarak size nasıl ulaşabileceğini ve onunla ne yapabileceğinizi görün. "2 of 3", olayın bir öncekini de taşıdığı anlamına gelir.
- **Rumours**, **Settings** ve **Log**. Günlük her geçişi (neden çalıştığı, modelin kaç olay sunduğu, kaçının tutulduğu ve geri kalanının neden düşürüldüğü) ve her haberi içerir: kimin getirdiği, neden, zarlar ve yanıtın onu anlatıp anlatmadığı.

## Haber size nasıl ulaşır

Her yanıttan önce uygulama, o anda sahneye ulaşabilecek bir haber arar ve en fazla birini alır. Yolu kendisi seçer:

- sahnede biri olaya katılmış ya da onu görmüştür ve gündeme getirir;
- sahnede biri söylentiyi duymuştur ve aktarır;
- tam bu yerde bir söylenti dolaşır ya da burada evinde bir grup vardır ve siz kulak misafiri olursunuz;
- tam bu yerde olmuştur ve bir izi bulunur;
- sizi tanıyan biri uzaktadır ve size bildirir: bir arama, bir mesaj, bir mektup;
- kamusal bir olay yakınlarda konuşulur.

Yanıt, haberle ve yoluyla kısa bir not alır, prompt'un "News from off screen" bölümünde. Yanıttan sonra Dashboard'un sensörü karakterinizin onu öğrenip öğrenmediğini söyler (zaten yaptığı okumaya bir satır daha, ekstra çağrı yok). Yanıt onu anlatmadıysa haber bir kez daha denenir, sonra ekran dışında kalır. Kırk yanıt boyunca kimsenin getiremediği haber bırakılır.

**News in the scene** (Settings) sıklığı belirler: **Usual** iki haber arasına en az 3 yanıt bırakır ve sonra her yanıtın 100'de 60 şansı vardır; **Rare** 8 yanıt ve 100'de 40'tır; **Never** işi karakterlere bırakır; onlar bildiklerini yine de hatırlayabilir. Haber hakkında olduğu kişiyi adlandırır ya da sorarsanız, zarsız gelir. Bir kavga ya da samimi bir sahne sırasında haber bekler. Gizli bir olay asla kendiliğinden gelmez.

Pencerede ya da Dashboard'un bloğunda bir haberle yapabilecekleriniz:

- **Pull into the scene**: bir sonraki yanıta gider, zarlı zarlı değil. Gizli bir olayın gelmesinin tek yolu budur.
- **Leave off screen**: yeniden getirilmez. **Undo my choice** ikisini de geri alır.
- **Remove**: söylentileriyle birlikte hikâyeden çıkar; bildirimde Undo vardır. World DM'in ve Dashboard'un zaten saydığı kalır.
- **Ask me first** açıkken haber, siz **Yes, into the scene** düğmesine basana dek bekler.

Haber anlatan bir yanıtın, düğmelerinin sonunda küçük bir **kum saati** düğmesi vardır. Basın: haberi görür, pencereyi açar ya da **Write it without the news**: yanıt yeniden oluşturulur ve haber beklemeye döner.

Notu yalnızca bir sohbette bırakmak için, Prompt panosunda ([[canvas]]) "News from off screen" seçeneğini kapatın.

## Olayların hikâyeye etkisi

Tutulan her olay, gerçekleştiği kişilerin ve onu görenlerin bir anısı olur, başka kimsenin değil: asla sizin karakterinizin. Kimsenin saklamadığı bir olay başkalarına da kendiliğinden ulaşır. Ondan sonra sahneye giren biri onu duymuştur: herhangi bir yerde kamusal bir olay, yerel bir olay ise sahne olayın kendi yerindeyse. Başından beri sizinle olan biri duymamıştır.

Bir yanıta hikâye kaydının olağan kurallarıyla ulaşır ([[litopys]]): o kişilerden biri konuştuğunda ya da o kişilerden biri sahnede olduğunda. Tek bir karakterin kartının yanıtında, sahnedeki diğer kişilerin bildikleri (kendi kartı olmayanlar), onların değil karakterin bilgisi olduğunu söyleyen ayrı bir not olarak gelir; gizli tuttukları dışarıda bırakılır. Bilen biri bunu açabilir, ima edebilir veya üzerine hareket edebilir; diğerleri edemez. Gizli bir olay ayrıca "kept secret" olarak işaretlenir, böylece bir grup yanıtına bunu kimin sakladığı söylenir. Olaylar Library'nin Facts bölümüne kopyalanmaz: her yanıt için Meanwhile dosyasından okunurlar, böylece saklamanın maliyeti yoktur ve kaydırmayla birlikte giderler. Prompt'un "What fired" paneli onları herhangi bir fact gibi listeler.

Meanwhile'ı kapatırsanız, olaylar anında yanıtlara ulaşmayı bırakır.

## Olayların değiştirdikleri

Bir olayın etkileri olabilir ve **Events change the world** açıkken (Meanwhile açık olduğu sürece açıktır) bunlar sayılır. Bir front'un saati bir adım ilerler. İki kişi yakınlaşır, soğur veya bozuşur ve Dashboard'un karakterler arası ilişkileri bunu izler; elle belirlediğiniz bir taraf sizin kalır. Yer değiştiren biri, hikâye onu yeniden gösterene dek bir sonraki geçişte yeni yerinde durur. Bir olayın dokunduğu kişi, onda bıraktığı ruh halini korur: ona gittiğinizde ya da mesajınızda adını andığınızda, yanıt onun nasıl olduğunu ve buna neyin yol açtığını bilir (gizli bir olaydaysa yalnızca içinde bir şey sakladığını bilir). World DM, bir sonraki sırasında ekran dışında olanları okur: dokunduğu kişilerin kayıtlarını günceller ve haberin bir arama, mesaj ya da konuşmayla sahneye ulaşmasına izin verebilir. Ona asla gizli bir olay söylenmez.

World DM ve Dashboard her olayı, zaten yaptıkları okumada bir kez sayar, böylece fazladan bir model çağrısı olmaz. Everything altında pencere, her olayın altında etkileri listeler ve biri beklerken "counted at the next reading" der. Bunu açmadan önceki olaylar sayılmaz.

## Ekran dışında kişinin kendi planları

Dashboard'un ayarlarında **Own plans** açıkken ([[dashboard]]), bir geçiş, uzakta olan birinin planını ilerletebilir. Uygulama, kendine ait açık bir planı olan bir kişiyi seçer ve 1'den 100'e kadar zar atar: 50'ye kadar sonraki adım yolunda gider, 75'e kadar sorunla karşılaşır, üstünde bu sefer hiçbir şey olmaz. Model, adımı olaylardan biri olarak yazar ve kişinin sonra ne yapmayı düşündüğünü söyler; Dashboard'daki plan bunu yeni sonraki adımı olarak alır ve uzun vadeli bir planın saati, adım yolunda gittiğinde ilerler. Karakteriniz hakkındaki bir plan asla bu şekilde ilerlemez. Kayıt, kimin planı olduğunu, zarı ve sonucu gösterir. **People follow their own plans** anahtarı bunu kapatır.

## Ekran dışında buluşmalar

Olaylar iki uzakta olan kişiyi aynı yerde bıraktığında, uygulama böyle bir çifti bir geçiş için seçer ve 1'den 100'e kadar zar atar: 60'a kadar buluşurlar. Model, buluşmayı olaylardan biri olarak yazar ve haberler o andan itibaren aralarında geçebilir. Kayıt, kimin, nerede olduğunu, zarı ve buluşup buluşmadıklarını gösterir. **People meet off screen** anahtarı bunu kapatır.

## Sözleşmeler

"Yarın sekizde geleceğim" tutulur. **People keep agreements** açıkken (Meanwhile açıkken açıktır), Dashboard'un sensörü kimin kiminle, ne üzerine, nerede ve ne zaman anlaştığını yazar. İki tarafın da kabul ettiği bir gün ya da saat gerekir; "bir gün" ve bir dilek sözleşme değildir. Hikayenin saati oraya geldiğinde, cevaba ne olduğu söylenir. Uygulama, sözleşme yapıldığında zar atmıştı: 70'e kadar kişi onu zamanında tutar, 85'e kadar 15 ila 57 dakika gecikir, 94'e kadar iptal edildiği haberi gelir, üstünde unutur. Hikaye zamanın çok ötesine atlarsa, cevaba nasıl gittiği söylenir. Ekstra model çağrısı yoktur ve World DM kapalıyken de çalışır. Sensörün hızlı modunda (**Fast: inside the story reply**) sözleşmeler kaydedilmez.

Liste Dashboard'da, **Quests** altında, **Agreements** kutusundadır. **Call off** birini kaldırır, bir Undo ile; **Show past** öncekileri, her birinin nasıl gittiği ve zarıyla listeler. Hâlâ bekleyen birinin zarı gösterilmez, böylece hikayeyi bozamaz. Cevabın anlaştıkları yerde kaydırılması sözleşmeyi geri alır.

## Dashboard'ın günlüğünde

Geniş Dashboard'da, bir karakterin **Journal**'ında, o karaktere olan olayları içeren bir **Off screen (Meanwhile)** bölümü vardır, en yeniden eskiye, pencerenin ayarının göstermesine izin verdiği ölçüde: Hints altında yalnızca nerede ve ne zaman, Everything altında metin ve Nothing altında hiçbir şey. Yalnızca Meanwhile dosyasını okur; Dashboard'a hiçbir şey yazmaz, böylece kaydırmayla gider ve ekstra ayar gerektirmez.

## Söylentiler

Meanwhile açıkken, insanlar duyduklarını da aktarır. Bir söylenti, ekran dışı bir olaydan ya da bazı kişilerin sakladığı bir gerçekten (hikâye kaydındaki bir sır) doğar; onu bir tanık ya da orada bulunmuş başka biri anlatır, hakkında olduğu kişi değil, ve yalnızca sahnede değilken. Doğru, bozulmuş (bir ayrıntısı değişmiş) ya da yanlış olabilir. Her geçişte bir söylentiyü taşıyan kişi onu bağlı olduğu birine (birlikte bir olayda bulunmuşlar, aynı yerde dururlar, Dashboard'da bir ilişkileri vardır ya da aynı gerçeği biliyorlar) anlatabilir ve yolda değişebilir. Her dinleyici duyduğu sürümü tutar. Orada bizzat bulunmuş kişilere söylenmez. Bir süre kimsenin aktarmadığı bir söylenti kaybolur. Settings'teki **Rumours spread** anahtarı bunu kapatır; Meanwhile açıkken açıktır.

Bir söylenti bütün bir grubu ya da yeri de dolaşabilir. Bir geçişte onu taşıyan biri oradaki herkese anlatabilir: kamusal bir şey için 100'de 55, yerel bir şey için 35 şans vardır. O andan itibaren o grubun ya da yerin insanları onu bilir. Sonradan gelenler de duyar ve içlerinden biri onu taşıyabilir, ayrıca ait olduğu başka bir gruba da. O yere gittiğinizde, tanıdığınız kimse orada olmasa bile kulak misafiri olabilirsiniz. Bir sır asla bu yoldan gitmez ve söylentinin hakkında olduğu kişi onu duymaz.

Gruplar ve yerler World DM'in kayıtlarından gelir. Bir kişi; kendi kaydı grubun ya da yerin adını andığında, grubun ya da yerin kaydı kişinin adını andığında ya da bir olay kişiyi o yerde bıraktığında oraya ait sayılır. Bir kartın "group: Name" etiketi de işe yarar. Settings'teki **Rumours go round groups and places** anahtarı bunu kapatır; altındaki satır bu sohbette kaç grup ve yer olduğunu söyler.

Ekstra bir çağrı gerektirmez: uygulama her adım için zar atar (sayılar günlükte) ve aynı geçişin model çağrısı sözcükleri yazar. Model, bir zarın istediği sözcükleri atlarsa o adım atlanır ve günlük bunu söyler.

**Rumours** sekmesi olaylarla aynı ayarı izler: Hints, bir söylentinin kimin hakkında olduğunu, kaç kişinin duyduğunu ve hangi grup ve yerlerin onu konuştuğunu gösterir; Everything, sözcükleri, doğru mu, bozulmuş mu yoksa yanlış mı olduğunu, kimin kime söylediğini ve her birinin ne duyduğunu gösterir. Bir söylenti, onu taşıyanlar için bir yanıta kulaktan dolma olarak ulaşır ("söylenti olarak duyuldu, doğru olduğundan emin değil"); bir anlatıcının yanıtı da bozulmuş ya da yanlış olduğunda söylenir. Bir sır hakkında doğru bir söylenti duyan biri artık ondan şüphelenir (bkz. [[litopys]] "Suspicions and secrets").

## Haberli mektuplar

**Letters from cards** açıkken (Characters > More), uzakta olan ve yerel ya da kamusal bir olaya katılmış ya da bir söylenti taşıyan bir karakter, bununla ilgili size kendi sesiyle kısa bir mektup yazabilir (bir söylenti dedikodu olarak). Mektupların olağan sınırları geçerlidir. Gizli bir olay asla yazılmaz. Mektup yazıldığında, karakteriniz o sohbette bunu biliyor sayılır. Mektubu açmak onu bütünüyle gösterir; mektubun **Reply in the chat** seçeneği, mektup mesaj kutusuna alıntılanmış olarak sohbeti açar.

## Social'da haberler

Social uygulaması, Roleplay kartlarınızdan biriyle oluşturulmuş bir karakterin, ekran dışında başına gelen bir şeyi ya da duyduğu bir söylentiyi forumunda anlatmasına izin verebilir: Social, profilin **Life** sekmesi, **Hears news from Roleplay**. Roleplay bunun için kısa bir yerel ve kamusal haber listesi tutar (asla bir sır değil); Social, Roleplay'i okumasına izin verdiğinizde bunu okur.

## Kaydırmalar ve silmeler

Bir olay, yeni bir söylenti ve bir söylentinin her adımı, gerçekleştiği yanıta aittir. O yanıtı yeniden oluşturursanız, yeni sürüm olay olmadan yazılır; o yanıtı kaydırır veya silerseniz, o geçişin olayları da hikâyeden gider ve sonraki geçiş hikâyeyi hâlâ orada olan son yanıttan yeniden okur.

İlgili: [[world-dm]], [[dashboard]], [[litopys]]. Sırların nasıl gösterildiği için [[litopys]] "Who knows" bölümüne bakın.
