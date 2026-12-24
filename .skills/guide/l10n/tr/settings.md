<!-- source: 97ea7c4d84d9 -->
# Roleplay'in ayarları nerede

Roleplay'in her şey için tek bir ayar sayfası yoktur. Ayarlar değiştirdikleri şeyin yanında durur ve ikisi ana Molfar Vertep Settings'tedir. Bu sayfa bir bulucudur.

## İki Settings, karıştırılmamalı

- **Ana Settings**, Molfar Vertep'in (tüm sayfanın dişlisi): modeller ve bağlantılar, tüm profilin yedekleri, güncellemeler. Modelleri orada seçin ve test edin; bkz. [[vertep:settings]] ve [[vertep:models]]. Orada yıldızlanan modeller bir sohbette hızlı anahtarlar olarak görünür.
- **Roleplay settings**: Home başlığındaki "Roleplay settings" düğmesi (telefonda, menüde). Ana Settings bu uygulamayı da listeler: en üstteki "Uygulama ayarları" altında uygulamaya dokunun (orada adı "Vertep"tir) ve bu sayfada açılır. Altı bölümü vardır: Appearance, Chat behaviour, Streaming, Import, My data ve Guide. Üstteki arama kutusu ayarları ve eylemleri bulur, başka kelimelerle de, ve satıra atlar. Kaydırıcıların − ve + düğmeleri ve bir sıfırlama vardır.

Bölümlerin kısaca yaptıkları: Appearance tek sayfada görünümle ilgili her şeydir ve her değişikliği aynı anda gösteren örnek bir sohbet içerir: **Language and theme**, **Chat text** (yazı tipi, boyut, aralık, tırnaklar), **Layout** (sohbet genişliği, arayüz boyutu, avatarlar) ve katlanmış olarak **More: text colours and CSS**. Her bloğun kendi **Defaults** düğmesi vardır ve ardından gelen bildirim her şeyi geri alabilir; Chat behaviour, How I write, What stands under messages, Pictures and the map ve More gruplarında anahtarlara sahiptir; Enter ile gönderme, "Ask before deleting chats", "Character sprites" ve "Spell check in the message box" ile "Autocorrect in the message box" gibi (son ikisi varsayılan olarak kapalıdır: yazım denetimi yanlış yazılmış sözcüklerin altını çizer ve düzeltme önerir, bu da uydurma adlarda çok fazla kırmızı demektir; otomatik düzeltme klavyenin sözcükleri değiştirmesine izin verir, bu da telefonda yıldızlar, tırnak işaretleri ve makrolarla çakışabilir; mesaj kutusunda ve genişletilmiş düzenleyicide geçerlidir); Streaming, yanıtların yazıldıkça mı yoksa bitince mi gösterileceğini seçer; Custom CSS en alttaki **Save changes** ile uygulanır; sayfadan ayrılırsanız yazdıklarınız korunur. Sohbet ve yardımcılar için modeller burada değildir: **Game setup → Models** içindedir, her kart şu anda hangi modelin çalıştığını ve nereden geldiğini söyler ("Character writing", "Structure it", "Fill empty" ve Soul rating'e hizmet eder). Import, preset'leri, karakterleri, regex betiklerini, lorebook'ları ve sohbetleri getirir (bir SillyTavern preset'i seçim listeleriyle Choices olarak, yazarın açıklamalarıyla not olarak ve "dokunma" blokları kilitli olarak gelir ve değişkenleri oradaki gibi çalışır, başka makroları tutan bir değer de buna dahildir; Roleplay'den dışa aktarılan bir preset tüm Choices'ıyla geri gelir). Bir yedek zip **My data** içinde geri yüklenir (Import'ta sizi oraya götüren bir düğme vardır). Oradaki **Restore** önce dosyada ne olduğunu söyler ve sorar. Ayrıca zip'lenmiş bir SillyTavern veri klasörünü veya SillyTavern'in "Download Backup" zip'ini de kabul eder: karakterler, lorebook'lar, preset'ler, personalar, gruplar ve sohbetler içeri gelir (bir grup, üyelerini kartlarının dosya adlarıyla, hangilerinin kapalı olduğunu, grubun nasıl yanıt verdiğini ve kendi sohbetlerini korur; kartı zip'te olmayan bir üye içe aktarma notlarında listelenir), bir karakterin sprite klasörü (`characters/<Name>/joy.png` ve benzerleri) o karakterin ifade resimleri olur. Büyük bir kütüphane birkaç parça halinde, sırayla gönderilir ve kart olmayan resimler (arka planlar, küçük resimler) dışarıda bırakılır; sohbet yedekleri, vektör dizinleri, yüklü uzantılar (kayıtlı regex betikleri kalır), kullanıcı dosyaları ve anahtarlar da öyle. Yaklaşık 3 MB'ı aşan tek bir sohbet içe aktarılmadı olarak listelenir: yalnızca o sohbeti "Chats" ile ayrıca içe aktarın; My data, Roleplay'in kendi verilerinin bir kopyasını zip olarak kaydeder ve geri yükler (tüm profil ana Settings'in Backup'ı ile kaydedilir), en altta **Reset look and settings** düğmesi vardır ve burada "Delete files of deleted chats" düğmesi vardır: 4.214.0 sürümünden önce silinen sohbetler Dashboard, dünya ve ajan kayıtlarını geride bıraktı; bu düğme kaç tane olduğunu söyler ve onayladıktan sonra onları kalıcı olarak siler; Guide, ilk sohbet turunu ve "What's new"i gösterir veya gizler.

## Roleplay'de başka yerde yaşayan ayarlar

- **Dashboard**: "Settings" düğmesi; Sensor, Event vocabulary, "What the model sees" ve "Tune with Molfar" sekmeleriyle. Bkz. [[dashboard]].
- **Litopys**: Library'deki "Litopys settings" dişlisi. Bkz. [[litopys]].
- **World DM**: sohbet başlığındaki World sayfası ve World bölümü; "World settings" DM modelini tutar. Bkz. [[world-dm]].
- **Agents**: Canvas'ın Agents ve "Agent sets" panoları ve sohbetin Agents sekmesi. Bkz. [[agents]].
- **Prompt ve sampling**: **Presets** bölümü (değiştirebileceğiniz bölümler, değişkenler, örnekleyiciler ve son isteğin önizlemesi) ve tek bir sohbet için Canvas'ın Prompt panosu. Bir sohbetin Preset paneli, preset'in adının altında bir "Works with" satırı gösterir: bu sohbetin preset'in kuralları olduğu özellikleri (Dashboard, Litopys, World DM, zarlar...) ve bunlardan hangilerinin bu sohbette kapalı olduğu.
- **Bir kartın kendine ait**: düzenleyici sekmeleri; renkler, regex ve gelişmiş seçenekler dahil. Bkz. [[characters]].
- **Lorebook'lar**: her kitabın kendi kuralları vardır (tarama derinliği, boyut sınırı, Global anahtarı). Bkz. [[memory]].
- **Inbox**, seni bekleyen sayılan şeyler için türe göre anahtarlara sahiptir: Litopys ayarlarındaki Notices bloğu (olgular, portre blokları, alışkanlıklar, görevler, hatalar); ruhlar için olan anahtar Dashboard ayarlarındadır ("Tell me about proposed souls"). Sohbet bildirimlerinde her türün kendi rengi vardır (bkz. [[litopys]]).

## Tools

**Tools** bölümü, Tools for the model (Tool Calling gibi eklenti panelleri), Text and voice ve System olarak gruplanmış bir sekme sırasıdır.

- **Regex**: yalnızca açtığınız yerlerde çalışan bul-değiştir betikleri. Flags kutusunda hiç bayrağı olmayan bir betik yalnızca ilk eşleşmeyi değiştirir (her eşleşme için `g` ekleyin; bir SillyTavern içe aktarımı kalıbın söylediğini korur). Çok uzun süren ya da sonucu tek bir mesajda yaklaşık üç milyon karakteri aşacak olan bir betik (her yerde boş bir dizeyle eşleşen ve değişimi bir sarmalayıcı olan bir kalıp) atlanır ve metin olduğu gibi gösterilir.
- **Translation**: sağlayıcı, iki dil ve otomatik çeviri modu; ayrıca açık sohbeti de çevirir.
- **Image Generation**: sohbet modeli sahneyi tanımlar ve bir görüntü modeli çizer. Varsayılan olarak kapalıdır. Etkileşimli mod açıkken önce her istemi kontrol edersiniz.
- **TTS**: yanıtları sesli okur. Varsayılan olarak kapalıdır.
- **Data Bank**: getirim için kullanılan metin belgeleri ([[memory]]).
- **Backgrounds**: sohbetlerinizin arkasındaki resimler.
- **MCP**: motorun paylaştığı araç sunucuları. Her biri bu uygulamada kapalı başlar; gerekeni açın.
- **Plugins**: uygulamanın arkasında hangi eklentilerin çalıştığını ve her birinin ne yapabileceğini gösterir. Kurma, etkinleştirme ve devre dışı bırakma burada değil, Molfar Vertep'teki Plugins düğmesiyle olur.
- **Tool Calling** (Tools for the model içinde): modelin yazarken araç kullanmasını sağlar. Dice Roller ve Picture yerleşiktir ve siz açana kadar kapalı kalır.

Ayrıca: **Shortcuts**, olaylarda kendiliğinden çalışabilen hızlı yanıtları tutar; Appearance'ta bir tema paleti hemen değiştirir, metin renkleri konuşmayı ve anlatımı yeniden renklendirir ve Custom CSS en son uygulanır. Bir sohbetin kendi CSS'i de olabilir: sohbette **⋮** menüsü > **Chat CSS** (telefonda: **Menu** > **Looks**). Yazdıkça görünür, yalnızca o sohbete uygulanır ve genel Custom CSS'i ile karakterin CSS'ini geçersiz kılar.

[[index]] sayfasına geri dön.
