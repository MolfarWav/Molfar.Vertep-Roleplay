<!-- source: 40ede62ee9ca -->
# Bu arada: ekran dışındaki hayat

Meanwhile, sahnede olmayan kişilerin hikâye devam ederken bir şeyler yapmasını sağlar: Bram limanda bir at satar, Ada defteri saklar, bir cephe hedefine bir adım daha yaklaşır. Bu bir test sürümüdür, varsayılan olarak kapalıdır.

## Açmak

Sohbetin **World** sayfasını açın ve **Meanwhile** kartını bulun. "Let people off screen act" seçeneğini açın. Bu anahtar tüm sohbetler için geçerlidir. **Dashboard**'ın açık olmasına ihtiyaç duyar, çünkü Meanwhile sahneleri oradan okur ve harekete geçecek birine ihtiyaç duyar: sahnede olmayan bir karakter kartı ya da World DM'nin defterindeki bir kişi.

## Ne zaman çalışır

Bir geçiş, en az iki yeni yanıt geldikten sonra ve ya yeni bir sahne başladığında ya da hikâye saati altı saat ilerlediğinde bir yanıttan sonra çalışır. Bir geçiş, bir model çağrısıdır. Kendi modelinizi ayarladıysanız (kartındaki **Meanwhile model** satırı) onu kullanır, aksi halde World DM'nin, Dashboard sensörünün, Library'nin, sohbetin, uygulamanın modelini kullanır. Kart hangisini kullandığını söyler. "Run a pass now" hemen bir geçiş çalıştırır.

Bir geçiş en fazla üç küçük olay ister. Az önce kapanan sahneyi, Dashboard'un açık ipliklerini, cepheleri ve her kişi için World DM'in onu en son nerede bıraktığını, ne istediğini, en yakın bağlarını ve daha önceki bir olayın onu nereye götürdüğünü okur; böylece bir olay, bırakıldığı anı yeniden oynatmak yerine onu ileriye taşır. Uygulama her birini kontrol eder: kişiler sohbetin tanıdığı kişiler olmalı, asla sizin karakteriniz ve asla sahnede olan biri olmamalı, ve etkiler kısa bir listeden gelmelidir. Kontrolden geçemeyen bir olay tamamen düşürülür ve günlük nedeni söyler. Aynı kişi hakkındaki daha önceki bir olayın söylediğini yeniden söyleyen bir olay da düşürülür ("repeats an earlier event"). Bir model hiçbir şey yanıtlamazsa veya yanıtının ortasında durursa, geçiş daha fazla alanla bir kez daha dener; başarısız olan bir geçiş on dakika bekler.

## Kartın gösterdikleri

- **What this card shows**: Nothing (yalnızca bir şey olduğunu), Hints (kim ve nerede) veya Everything. Varsayılan Hints'tir, böylece hikâye sizin için bozulmaz.
- **Off screen so far**: olaylar, o ayarın izin verdiği ölçüde.
- **Log**: her geçiş: neden çalıştı (sahne kapandı, zaman geçti, elle), modelin kaç olay sunduğu ve kaçının tutulduğu, geri kalanının neden düşürüldüğü ve başarısız olduğunda hata.

## Olayların hikâyeye etkisi

Tutulan her olay, gerçekleştiği kişilerin ve onu görenlerin bir anısı olur, başka kimsenin değil: asla sizin karakterinizin. Bir yanıta hikâye kaydının olağan kurallarıyla ulaşır ([[litopys]]): o kişilerden biri konuştuğunda ya da bir anlatıcının veya bir grubun yanıtı için o kişilerden biri sahnede olduğunda. Bilen biri bunu açabilir, ima edebilir veya üzerine hareket edebilir; diğerleri edemez. Gizli bir olay ayrıca "kept secret" olarak işaretlenir, böylece bir grup yanıtına bunu kimin sakladığı söylenir. Olaylar Library'nin Facts bölümüne kopyalanmaz: her yanıt için Meanwhile dosyasından okunurlar, böylece saklamanın maliyeti yoktur ve kaydırmayla birlikte giderler. Prompt'un "What fired" paneli onları herhangi bir fact gibi listeler.

Meanwhile'ı kapatırsanız, olaylar anında yanıtlara ulaşmayı bırakır.

## Olayların değiştirdikleri

Bir olayın etkileri olabilir ve **Events change the world** açıkken (Meanwhile açık olduğu sürece açıktır) bunlar sayılır. Bir front'un saati bir adım ilerler. İki kişi yakınlaşır, soğur veya bozuşur ve Dashboard'un karakterler arası ilişkileri bunu izler; elle belirlediğiniz bir taraf sizin kalır. Yer değiştiren biri, hikâye onu yeniden gösterene dek bir sonraki geçişte yeni yerinde durur. Bir olayın dokunduğu kişi, onda bıraktığı ruh halini korur: ona gittiğinizde ya da mesajınızda adını andığınızda, yanıt onun nasıl olduğunu ve buna neyin yol açtığını bilir (gizli bir olaydaysa yalnızca içinde bir şey sakladığını bilir). World DM, bir sonraki sırasında ekran dışında olanları okur: dokunduğu kişilerin kayıtlarını günceller ve haberin bir arama, mesaj ya da konuşmayla sahneye ulaşmasına izin verebilir. Ona asla gizli bir olay söylenmez.

World DM ve Dashboard her olayı, zaten yaptıkları okumada bir kez sayar, böylece fazladan bir model çağrısı olmaz. Everything altında kart, her olayın altında etkileri listeler ve biri beklerken "counted at the next reading" der. Bunu açmadan önceki olaylar sayılmaz.

## Ekran dışında kişinin kendi planları

Dashboard'un ayarlarında **Own plans** açıkken ([[dashboard]]), bir geçiş, uzakta olan birinin planını ilerletebilir. Uygulama, kendine ait açık bir planı olan bir kişiyi seçer ve 1'den 100'e kadar zar atar: 50'ye kadar sonraki adım yolunda gider, 75'e kadar sorunla karşılaşır, üstünde bu sefer hiçbir şey olmaz. Model, adımı olaylardan biri olarak yazar ve kişinin sonra ne yapmayı düşündüğünü söyler; Dashboard'daki plan bunu yeni sonraki adımı olarak alır ve uzun vadeli bir planın saati, adım yolunda gittiğinde ilerler. Karakteriniz hakkındaki bir plan asla bu şekilde ilerlemez. Kayıt, kimin planı olduğunu, zarı ve sonucu gösterir. **People follow their own plans** anahtarı bunu kapatır.

## Ekran dışında buluşmalar

Olaylar iki uzakta olan kişiyi aynı yerde bıraktığında, uygulama böyle bir çifti bir geçiş için seçer ve 1'den 100'e kadar zar atar: 60'a kadar buluşurlar. Model, buluşmayı olaylardan biri olarak yazar ve haberler o andan itibaren aralarında geçebilir. Kayıt, kimin, nerede olduğunu, zarı ve buluşup buluşmadıklarını gösterir. **People meet off screen** anahtarı bunu kapatır.

## Sözleşmeler

"Yarın sekizde geleceğim" tutulur. **People keep agreements** açıkken (Meanwhile açıkken açıktır), Dashboard'un sensörü kimin kiminle, ne üzerine, nerede ve ne zaman anlaştığını yazar. İki tarafın da kabul ettiği bir gün ya da saat gerekir; "bir gün" ve bir dilek sözleşme değildir. Hikayenin saati oraya geldiğinde, cevaba ne olduğu söylenir. Uygulama, sözleşme yapıldığında zar atmıştı: 70'e kadar kişi onu zamanında tutar, 85'e kadar 15 ila 57 dakika gecikir, 94'e kadar iptal edildiği haberi gelir, üstünde unutur. Hikaye zamanın çok ötesine atlarsa, cevaba nasıl gittiği söylenir. Ekstra model çağrısı yoktur ve World DM kapalıyken de çalışır. Sensörün hızlı modunda (**Fast: inside the story reply**) sözleşmeler kaydedilmez.

Liste Dashboard'da, **Quests** altında, **Agreements** kutusundadır. **Call off** birini kaldırır, bir Undo ile; **Show past** öncekileri, her birinin nasıl gittiği ve zarıyla listeler. Hâlâ bekleyen birinin zarı gösterilmez, böylece hikayeyi bozamaz. Cevabın anlaştıkları yerde kaydırılması sözleşmeyi geri alır.

## Dashboard'ın günlüğünde

Geniş Dashboard'da, bir karakterin **Journal**'ında, o karaktere olan olayları içeren bir **Off screen (Meanwhile)** bölümü vardır, en yeniden eskiye, kartın ayarının göstermesine izin verdiği ölçüde: Hints altında yalnızca nerede ve ne zaman, Everything altında metin ve Nothing altında hiçbir şey. Yalnızca Meanwhile dosyasını okur; Dashboard'a hiçbir şey yazmaz, böylece kaydırmayla gider ve ekstra ayar gerektirmez. Telefonda Journal gösterilmez.

## Söylentiler

Meanwhile açıkken, insanlar duyduklarını da aktarır. Bir söylenti, ekran dışı bir olaydan ya da bazı kişilerin sakladığı bir gerçekten (hikâye kaydındaki bir sır) doğar; bunu bilen ve sahnede olmayan biri tarafından anlatılır. Doğru, bozulmuş (bir ayrıntısı değişmiş) ya da yanlış olabilir. Her aktarımda, bir söylentiyi taşıyan kişi onu bağlı olduğu birine (birlikte bir olayda bulunmuşlar ya da aynı gerçeği biliyorlar) anlatabilir ve yolda değişebilir. Bir süre kimsenin aktarmadığı bir söylenti kaybolur. Meanwhile anahtarının altındaki **Rumours spread** anahtarı bunu kapatır; Meanwhile açıkken açıktır.

Ekstra bir çağrı gerektirmez: uygulama her adım için zar atar (sayılar günlükte) ve aynı geçişin model çağrısı sözcükleri yazar. Model, bir zarın istediği sözcükleri atlarsa o adım atlanır ve günlük bunu söyler.

Kartın **Rumours** listesi, olaylarla aynı ayarı izler: Hints, bir söylentinin kimin hakkında olduğunu ve kaç kişinin duyduğunu gösterir; Everything, sözcükleri, doğru mu, bozulmuş mu yoksa yanlış mı olduğunu, kimin kime söylediğini ve her birinin ne duyduğunu gösterir. Bir söylenti, onu taşıyanlar için bir yanıt olarak kulaktan dolma olarak ulaşır ("söylenti olarak duyuldu, doğru olduğundan emin değil"); bir anlatıcının yanıtı da bozulmuş ya da yanlış olduğunda söylenir. Bir sır hakkında doğru bir söylenti duyan biri artık ondan şüphelenir (bkz. [[litopys]] "Suspicions and secrets").

## Haberli mektuplar

**Letters from cards** açıkken (Characters > More), uzakta olan ve yerel ya da kamusal bir olaya katılmış ya da bir söylenti taşıyan bir karakter, bununla ilgili size kendi sesiyle kısa bir mektup yazabilir (bir söylenti dedikodu olarak). Mektupların olağan sınırları geçerlidir. Gizli bir olay asla yazılmaz. Mektup yazıldığında, karakteriniz o sohbette bunu biliyor sayılır. Mektubu açmak onu bütünüyle gösterir; mektubun **Reply in the chat** seçeneği, mektup mesaj kutusuna alıntılanmış olarak sohbeti açar.

## Social'da haberler

Social uygulaması, Roleplay kartlarınızdan biriyle oluşturulmuş bir karakterin, ekran dışında başına gelen bir şeyi ya da duyduğu bir söylentiyi forumunda anlatmasına izin verebilir: Social, profilin **Life** sekmesi, **Hears news from Roleplay**. Roleplay bunun için kısa bir yerel ve kamusal haber listesi tutar (asla bir sır değil); Social, Roleplay'i okumasına izin verdiğinizde bunu okur.

## Kaydırmalar ve silmeler

Bir olay, yeni bir söylenti ve bir söylentinin her adımı, gerçekleştiği yanıta aittir. O yanıtı yeniden oluşturursanız, yeni sürüm olay olmadan yazılır; o yanıtı kaydırır veya silerseniz, o geçişin olayları da hikâyeden gider ve sonraki geçiş hikâyeyi hâlâ orada olan son yanıttan yeniden okur.

İlgili: [[world-dm]], [[dashboard]], [[litopys]]. Sırların nasıl gösterildiği için [[litopys]] "Who knows" bölümüne bakın.
