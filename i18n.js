// i18n Configuration
const LANGUAGE_KEY = 'siteLanguage';

let currentLanguage = localStorage.getItem('siteLanguage') || 'en';
let translations = {};
const TRANSLATION_CACHE = {};
const RUNTIME_TEXT_NODE_SOURCE = new WeakMap();

const RUNTIME_TRANSLATIONS = {
    'Home': { zh: '首页', es: 'Inicio', fr: 'Accueil', ja: 'ホーム', ko: '홈', ar: 'الرئيسية' },
    'Solutions': { zh: '解决方案', es: 'Soluciones', fr: 'Solutions', ja: 'ソリューション', ko: '솔루션', ar: 'الحلول' },
    'Industries': { zh: '行业应用', es: 'Industrias', fr: 'Secteurs', ja: '業界', ko: '산업', ar: 'الصناعات' },
    'Case Studies': { zh: '案例研究', es: 'Casos de estudio', fr: 'Études de cas', ja: '導入事例', ko: '사례 연구', ar: 'دراسات الحالة' },
    'Blog': { zh: '博客', es: 'Blog', fr: 'Blog', ja: 'ブログ', ko: '블로그', ar: 'المدونة' },
    'About': { zh: '关于我们', es: 'Acerca de', fr: 'À propos', ja: '会社情報', ko: '회사 소개', ar: 'من نحن' },
    'Contact': { zh: '联系我们', es: 'Contacto', fr: 'Contact', ja: 'お問い合わせ', ko: '문의', ar: 'اتصل بنا' },
    'Industrial Automation Solutions': { zh: '工业自动化解决方案', es: 'Soluciones de automatización industrial', fr: 'Solutions d’automatisation industrielle', ja: '産業自動化ソリューション', ko: '산업 자동화 솔루션', ar: 'حلول الأتمتة الصناعية' },
    'Smart warehouse and factory integration': { zh: '智能仓储与工厂集成', es: 'Integración de almacenes y fábricas inteligentes', fr: 'Intégration d’entrepôts et d’usines intelligents', ja: 'スマート倉庫と工場の統合', ko: '스마트 창고 및 공장 통합', ar: 'تكامل المستودعات والمصانع الذكية' },
    'Warehouse Automation': { zh: '仓储自动化', es: 'Automatización de almacenes', fr: 'Automatisation d’entrepôt', ja: '倉庫自動化', ko: '창고 자동화', ar: 'أتمتة المستودعات' },
    'Smart Factory': { zh: '智能工厂', es: 'Fábrica inteligente', fr: 'Usine intelligente', ja: 'スマートファクトリー', ko: '스마트 팩토리', ar: 'المصنع الذكي' },
    'Industrial Manufacturing': { zh: '工业制造', es: 'Fabricación industrial', fr: 'Fabrication industrielle', ja: '産業製造', ko: '산업 제조', ar: 'التصنيع الصناعي' },
    'Resources': { zh: '资源中心', es: 'Recursos', fr: 'Ressources', ja: 'リソース', ko: '자료', ar: 'الموارد' },
    'Knowledge Center': { zh: '知识中心', es: 'Centro de conocimiento', fr: 'Centre de connaissances', ja: 'ナレッジセンター', ko: '지식 센터', ar: 'مركز المعرفة' },
    'YouTube Channel': { zh: 'YouTube 频道', es: 'Canal de YouTube', fr: 'Chaîne YouTube', ja: 'YouTubeチャンネル', ko: 'YouTube 채널', ar: 'قناة يوتيوب' },
    'Website: 13asrs.com': { zh: '网站：13asrs.com', es: 'Sitio web: 13asrs.com', fr: 'Site web : 13asrs.com', ja: 'ウェブサイト：13asrs.com', ko: '웹사이트: 13asrs.com', ar: 'الموقع: 13asrs.com' },
    'Email: pjm@13asrs.com': { zh: '邮箱：pjm@13asrs.com', es: 'Correo: pjm@13asrs.com', fr: 'E-mail : pjm@13asrs.com', ja: 'メール：pjm@13asrs.com', ko: '이메일: pjm@13asrs.com', ar: 'البريد الإلكتروني: pjm@13asrs.com' },
    'Location: China': { zh: '所在地：中国', es: 'Ubicación: China', fr: 'Localisation : Chine', ja: '所在地：中国', ko: '위치: 중국', ar: 'الموقع: الصين' },
    '13ASRS Industrial Automation': { zh: '13ASRS 工业自动化' },
    'Industrial Automation Solutions for Warehouses and Factories': { zh: '面向仓库与工厂的工业自动化解决方案' },
    'Warehouse automation, smart factory systems, packaging technologies, and industrial manufacturing solutions designed to improve efficiency, productivity, and operational performance.': { zh: '提供仓储自动化、智能工厂系统、包装技术和工业制造解决方案，帮助提升效率、产能和运营表现。' },
    'Explore Solutions': { zh: '查看解决方案', es: 'Ver soluciones', fr: 'Voir les solutions', ja: 'ソリューションを見る', ko: '솔루션 보기', ar: 'استعرض الحلول' },
    'Discuss Your Project': { zh: '咨询项目', es: 'Hablemos de su proyecto', fr: 'Discuter de votre projet', ja: 'プロジェクトを相談する', ko: '프로젝트 상담', ar: 'ناقش مشروعك' },
    'Core Solutions': { zh: '核心解决方案' },
    'Automation technologies designed to solve real warehouse, production, and material handling challenges.': { zh: '面向真实仓储、生产和物料搬运问题的自动化技术。' },
    'Explore integrated solutions across warehousing, manufacturing, packaging, and industrial processing.': { zh: '探索覆盖仓储、制造、包装和工业加工的一体化解决方案。' },
    'ASRS & Smart Warehouse Solutions': { zh: 'ASRS 与智能仓储解决方案' },
    'Shuttle ASRS, stacker crane, miniload, cold storage, conveyors, WMS/WES, and AGV logistics.': { zh: '穿梭车 ASRS、堆垛机、Miniload、冷库、输送线、WMS/WES 和 AGV 物流。' },
    'Smart Factory Automation': { zh: '智能工厂自动化' },
    'Automated production lines, robotic automation, intelligent material handling, factory upgrades, and multi-machine systems.': { zh: '自动化产线、机器人自动化、智能物料搬运、工厂升级和多设备系统。' },
    'Industrial Machinery Solutions': { zh: '工业机械解决方案' },
    'Printing, packaging, filling, film blowing, bag making, laser equipment, and supporting manufacturing systems.': { zh: '印刷、包装、灌装、吹膜、制袋、激光设备及配套制造系统。' },
    'Featured Case Studies': { zh: '精选案例' },
    'Real Projects. Practical Solutions.': { zh: '真实项目，实用方案。' },
    'Why Automation Projects Succeed': { zh: '自动化项目成功的关键' },
    'Project success depends on planning, integration, delivery, reliability, and handover.': { zh: '项目成功取决于规划、集成、交付、可靠性和移交。' },
    'Engineering Design': { zh: '工程设计' },
    'Technology Integration': { zh: '技术集成' },
    'Project Delivery': { zh: '项目交付' },
    'Operational Reliability': { zh: '运行可靠性' },
    'Knowledge Transfer': { zh: '知识移交' },
    'Practical automation insights, without the empty waiting room.': { zh: '实用自动化知识，不讲空话。' },
    'Visit Knowledge Center': { zh: '访问知识中心' },
    'Why Choose 13ASRS': { zh: '为什么选择 13ASRS' },
    'Why Companies Work With 13ASRS': { zh: '企业为什么与 13ASRS 合作' },
    'Real Project Experience': { zh: '真实项目经验' },
    'Engineering Integration': { zh: '工程集成能力' },
    'Global Manufacturing Resources': { zh: '全球制造资源' },
    'Warehouse & Factory Automation Expertise': { zh: '仓库与工厂自动化经验' },
    'Practical Automation Solutions': { zh: '实用自动化方案' },
    'Long-Term Project Support': { zh: '长期项目支持' },
    'Business Challenge': { zh: '业务挑战' },
    'Start with Your Business Challenge': { zh: '从您的业务挑战开始' },
    'Automation Solutions Designed Around Real Operational Challenges.': { zh: '围绕真实运营挑战设计的自动化解决方案。' },
    'Industries We Support': { zh: '我们支持的行业' },
    'Industry Cards': { zh: '行业卡片' },
    'Explore Solutions by Technology': { zh: '按技术查看解决方案' },
    'Connect industry challenges with practical automation technologies.': { zh: '将行业挑战与实用自动化技术连接起来。' },
    'Food & Beverage': { zh: '食品饮料' },
    'Chemical Industry': { zh: '化工行业' },
    'Packaging & Converting': { zh: '包装与复合加工' },
    'Cold Storage': { zh: '冷库' },
    'Pharmaceutical': { zh: '医药' },
    'Printing Industry': { zh: '印刷行业' },
    'Logistics & Distribution': { zh: '物流与配送' },
    'Electronics Manufacturing': { zh: '电子制造' },
    'Automotive Manufacturing': { zh: '汽车制造' },
    'Project Reference Library': { zh: '项目案例库' },
    'Real project references for warehouse, factory, and industrial automation planning.': { zh: '用于仓库、工厂和工业自动化规划的真实项目案例。' },
    'Case Library': { zh: '案例库' },
    'Explore Solutions Related to These Projects': { zh: '查看这些项目相关的解决方案' },
    'Move from project examples to practical automation planning.': { zh: '从项目案例进入实际自动化规划。' },
    'Browse Project Library': { zh: '浏览项目库' },
    'Browse by Industry and Technology': { zh: '按行业和技术浏览' },
    'View complete case and video': { zh: '查看完整案例和视频' },
    'Published Articles': { zh: '已发布文章' },
    'Latest Blog Posts': { zh: '最新博客文章' },
    'Browse published automation articles from the CMS. Drafts stay hidden until they are published from the admin panel.': { zh: '浏览 CMS 已发布的自动化文章，草稿在后台发布前不会显示。' },
    'Read article': { zh: '阅读文章', es: 'Leer artículo', fr: 'Lire l’article', ja: '記事を読む', ko: '글 읽기', ar: 'اقرأ المقال' },
    'Global Industrial Automation Solutions Partner': { zh: '全球工业自动化解决方案合作伙伴' },
    'What We Do': { zh: '我们做什么' },
    'How We Work': { zh: '我们的工作方式' },
    'From Concept to Operational Performance.': { zh: '从概念到稳定运营。' },
    'Discover': { zh: '需求了解' },
    'Design': { zh: '方案设计' },
    'Integrate': { zh: '系统集成' },
    'Deliver': { zh: '项目交付' },
    'Optimize': { zh: '持续优化' },
    'What Makes Us Different': { zh: '我们的不同之处' },
    'Focused on business outcomes, not equipment listings.': { zh: '关注业务结果，而不是简单罗列设备。' },
    'Engineering-Oriented': { zh: '工程导向' },
    'Solution-Focused': { zh: '方案导向' },
    'Project-Based': { zh: '项目经验驱动' },
    'Global Perspective': { zh: '全球视野' },
    'Our Focus Areas': { zh: '重点领域' },
    'What We Support': { zh: '我们支持的方向' },
    'Locations': { zh: '服务地点' },
    'Tell Us About Your Project': { zh: '告诉我们您的项目' },
    'Project Information': { zh: '项目信息' },
    'How We Can Help': { zh: '我们可以如何帮助' },
    'Practical guidance for automation planning and project evaluation.': { zh: '为自动化规划和项目评估提供实用建议。' },
    'Other Ways to Reach Us': { zh: '其他联系方式' },
    'Prefer direct contact?': { zh: '希望直接联系？' },
    'Company Name': { zh: '公司名称', es: 'Nombre de la empresa', fr: 'Nom de l’entreprise', ja: '会社名', ko: '회사명', ar: 'اسم الشركة' },
    'Industry': { zh: '行业', es: 'Industria', fr: 'Secteur', ja: '業界', ko: '산업', ar: 'الصناعة' },
    'Country / Region': { zh: '国家 / 地区', es: 'País / Región', fr: 'Pays / Région', ja: '国 / 地域', ko: '국가 / 지역', ar: 'الدولة / المنطقة' },
    'Contact Person': { zh: '联系人', es: 'Persona de contacto', fr: 'Contact', ja: '担当者', ko: '담당자', ar: 'الشخص المسؤول' },
    'Email': { zh: '邮箱', es: 'Correo', fr: 'E-mail', ja: 'メール', ko: '이메일', ar: 'البريد الإلكتروني' },
    'Phone': { zh: '电话', es: 'Teléfono', fr: 'Téléphone', ja: '電話', ko: '전화', ar: 'الهاتف' },
    'WhatsApp': { zh: 'WhatsApp' },
    'WeChat (Optional)': { zh: '微信（选填）' },
    'Automation Interest': { zh: '感兴趣的自动化方向' },
    'Estimated Project Budget': { zh: '预估项目预算' },
    'Detailed Requirements': { zh: '详细需求' },
    'Request Project Consultation': { zh: '提交项目咨询', es: 'Solicitar consulta', fr: 'Demander une consultation', ja: 'プロジェクト相談を依頼', ko: '프로젝트 상담 요청', ar: 'طلب استشارة مشروع' },
    'Select industry': { zh: '选择行业' },
    'Select automation interest': { zh: '选择自动化方向' },
    'Select estimated project budget': { zh: '选择预估项目预算' },
    'Not Sure Yet': { zh: '暂不确定' },
    'Not decided yet': { zh: '暂未决定' },
    'Loading latest blog posts...': { zh: '正在加载最新博客...' },
    'Unable to load blog posts.': { zh: '无法加载博客文章。' },
    'Learn more': { zh: '了解更多', es: 'Saber más', fr: 'En savoir plus', ja: '詳細を見る', ko: '더 알아보기', ar: 'اعرف المزيد' },
    'Sending...': { zh: '发送中...', es: 'Enviando...', fr: 'Envoi en cours...', ja: '送信中...', ko: '전송 중...', ar: 'جارٍ الإرسال...' },
    'Industry: All': { zh: '行业：全部' },
    'Solution: All': { zh: '解决方案：全部' },
    'ASRS / Automated Storage & Retrieval Systems': { zh: 'ASRS / 自动存取系统' },
    'Conveyor Systems / Automated Transport': { zh: '输送系统 / 自动运输' },
    'Smart Factory / Factory Automation': { zh: '智能工厂 / 工厂自动化' },
    'Production Line Automation': { zh: '产线自动化' },
    'Packaging Automation': { zh: '包装自动化' },
    'Intelligent WMS / WES Integration': { zh: '智能 WMS / WES 集成' },
    'Robotics Integration': { zh: '机器人集成' },
    'Other Industrial Automation Solutions': { zh: '其他工业自动化方案' },
    'Pharmaceutical & Biotech': { zh: '医药与生物科技' },
    'Packaging & Printing': { zh: '包装与印刷' },
    'Cold Chain / Frozen Food': { zh: '冷链 / 冷冻食品' },
    'E-commerce Fulfillment': { zh: '电商履约' },
    'Manufacturing / Industrial': { zh: '制造 / 工业' },
    'Chemical & Petrochemical': { zh: '化工与石化' },
    'Automotive & Transportation': { zh: '汽车与运输' },
    'Electronics & Semiconductors': { zh: '电子与半导体' },
    'Other': { zh: '其他' },
    'Fetching the latest published blog posts.': { zh: '正在获取最新发布的博客文章。' },
    'Loading published articles': { zh: '正在加载已发布文章' },
    'Media placeholder': { zh: '媒体占位符' },
    'Project References': { zh: '项目参考' },
    'Review case examples before planning your next automation project.': { zh: '在规划下一个自动化项目之前，查看案例示例。' },
    'AGV / AMR Logistics': { zh: 'AGV / AMR 物流' },
    'Shuttle System': { zh: '穿梭车系统' },
    'Stacker Crane ASRS': { zh: '堆垛机 ASRS' },
    'Printing & Packaging Systems': { zh: '印刷与包装系统' },
    'Filling Systems': { zh: '灌装系统' },
    'Film Blowing Systems': { zh: '吹膜系统' },
    'Laser Processing Equipment': { zh: '激光加工设备' },
    'Warehousing & Logistics': { zh: '仓储与物流' },
    'Building Materials': { zh: '建材' },
    'Under USD 300K': { zh: '30 万美元以下' },
    'USD 300K - 800K': { zh: '30 万 - 80 万美元' },
    'USD 800K - 2M': { zh: '80 万 - 200 万美元' },
    'USD 2M - 5M': { zh: '200 万 - 500 万美元' },
    'USD 5M+': { zh: '500 万美元以上' }
};

const UI_GLOSSARY = {
        "About": { zh: "关于我们", es: "Nosotros", fr: "À propos", ja: "会社概要", ko: "회사 소개", ar: "من نحن" },
        "About 13ASRS": { zh: "关于 13ASRS", es: "Sobre 13ASRS", fr: "À propos de 13ASRS", ja: "13ASRSについて", ko: "13ASRS 소개", ar: "حول 13ASRS" },
        "Blog": { zh: "博客", es: "Blog", fr: "Blog", ja: "ブログ", ko: "블로그", ar: "المدونة" },
        "Insights": { zh: "洞察", es: "Análisis", fr: "Analyses", ja: "インサイト", ko: "인사이트", ar: "رؤى" },
        "Menu": { zh: "菜单", es: "Menú", fr: "Menu", ja: "メニュー", ko: "메뉴", ar: "القائمة" },
        "All": { zh: "全部", es: "Todos", fr: "Tous", ja: "すべて", ko: "전체", ar: "الكل" },
        "All Industries": { zh: "全部行业", es: "Todas las industrias", fr: "Tous les secteurs", ja: "すべての業界", ko: "모든 산업", ar: "جميع القطاعات" },
        "All Solutions": { zh: "全部方案", es: "Todas las soluciones", fr: "Toutes les solutions", ja: "すべてのソリューション", ko: "모든 솔루션", ar: "جميع الحلول" },
        "All Categories": { zh: "全部分类", es: "Todas las categorías", fr: "Toutes les catégories", ja: "すべてのカテゴリー", ko: "모든 카테고리", ar: "جميع الفئات" },
        "Industry": { zh: "行业", es: "Sector", fr: "Secteur", ja: "業界", ko: "산업", ar: "القطاع" },
        "Function": { zh: "功能", es: "Función", fr: "Fonction", ja: "機能", ko: "기능", ar: "الوظيفة" },
        "Application": { zh: "应用场景", es: "Aplicación", fr: "Application", ja: "用途", ko: "응용 분야", ar: "التطبيق" },
        "Applications": { zh: "应用场景", es: "Aplicaciones", fr: "Applications", ja: "用途", ko: "응용 분야", ar: "التطبيقات" },
        "Solutions": { zh: "解决方案", es: "Soluciones", fr: "Solutions", ja: "ソリューション", ko: "솔루션", ar: "الحلول" },
        "Solution": { zh: "解决方案", es: "Solución", fr: "Solution", ja: "ソリューション", ko: "솔루션", ar: "الحل" },
        "Industries": { zh: "行业", es: "Industrias", fr: "Secteurs", ja: "業界", ko: "산업", ar: "القطاعات" },
        "Case Studies": { zh: "案例研究", es: "Casos de estudio", fr: "Études de cas", ja: "導入事例", ko: "적용 사례", ar: "دراسات الحالة" },
        "Case Study": { zh: "案例", es: "Caso de estudio", fr: "Étude de cas", ja: "導入事例", ko: "적용 사례", ar: "دراسة حالة" },
        "Contact": { zh: "联系我们", es: "Contacto", fr: "Contact", ja: "お問い合わせ", ko: "문의하기", ar: "اتصل بنا" },
        "Contact Us": { zh: "联系我们", es: "Contáctanos", fr: "Nous contacter", ja: "お問い合わせ", ko: "문의하기", ar: "اتصل بنا" },
        "Home": { zh: "首页", es: "Inicio", fr: "Accueil", ja: "ホーム", ko: "홈", ar: "الرئيسية" },
        "Read More": { zh: "阅读更多", es: "Leer más", fr: "Lire la suite", ja: "続きを読む", ko: "자세히 보기", ar: "اقرأ المزيد" },
        "Read More \u2192": { zh: "阅读更多 →", es: "Leer más →", fr: "Lire la suite →", ja: "続きを読む →", ko: "자세히 보기 →", ar: "اقرأ المزيد ←" },
        "Read Article": { zh: "阅读文章", es: "Leer artículo", fr: "Lire l'article", ja: "記事を読む", ko: "기사 읽기", ar: "اقرأ المقال" },
        "View complete case and video": { zh: "查看完整案例和视频", es: "Ver caso completo y video", fr: "Voir le cas complet et la vidéo", ja: "事例と動画を見る", ko: "전체 사례 및 영상 보기", ar: "عرض الحالة الكاملة والفيديو" },
        "Back to Blog": { zh: "返回博客", es: "Volver al blog", fr: "Retour au blog", ja: "ブログ一覧へ", ko: "블로그로 돌아가기", ar: "العودة إلى المدونة" },
        "Back to Case Studies": { zh: "返回案例列表", es: "Volver a casos de estudio", fr: "Retour aux études de cas", ja: "事例一覧へ戻る", ko: "사례로 돌아가기", ar: "العودة إلى دراسات الحالة" },
        "Related Projects": { zh: "相关项目", es: "Proyectos relacionados", fr: "Projets connexes", ja: "関連プロジェクト", ko: "관련 프로젝트", ar: "مشاريع ذات صلة" },
        "Related Case Studies": { zh: "相关案例", es: "Casos relacionados", fr: "Cas connexes", ja: "関連事例", ko: "관련 사례", ar: "حالات ذات صلة" },
        "Project Gallery": { zh: "项目图库", es: "Galería del proyecto", fr: "Galerie du projet", ja: "プロジェクトギャラリー", ko: "프로젝트 갤러리", ar: "معرض المشروع" },
        "Summary": { zh: "摘要", es: "Resumen", fr: "Résumé", ja: "概要", ko: "요약", ar: "الملخص" },
        "Challenge": { zh: "挑战", es: "Desafío", fr: "Défi", ja: "課題", ko: "과제", ar: "التحدي" },
        "Workflow & Layout": { zh: "工艺流程与布局", es: "Flujo de trabajo y distribución", fr: "Flux de travail et agencement", ja: "ワークフローとレイアウト", ko: "작업 흐름 및 배치", ar: "سير العمل والتصميم" },
        "Results & ROI": { zh: "成果与投资回报", es: "Resultados y ROI", fr: "Résultats et ROI", ja: "成果とROI", ko: "성과 및 ROI", ar: "النتائج والعائد على الاستثمار" },
        "Equipment List": { zh: "设备清单", es: "Lista de equipos", fr: "Liste des équipements", ja: "設備リスト", ko: "설비 목록", ar: "قائمة المعدات" },
        "Key Points": { zh: "核心要点", es: "Puntos clave", fr: "Points clés", ja: "ポイント", ko: "핵심 포인트", ar: "النقاط الرئيسية" },
        "Project Overview / Opening": { zh: "项目概述", es: "Descripción general / Apertura", fr: "Aperçu du projet / Ouverture", ja: "プロジェクト概要", ko: "프로젝트 개요", ar: "نظرة عامة على المشروع" },
        "Loading...": { zh: "加载中…", es: "Cargando…", fr: "Chargement…", ja: "読み込み中…", ko: "로딩 중…", ar: "جارٍ التحميل…" },
        "Loading latest case studies...": { zh: "正在加载最新案例…", es: "Cargando los últimos casos de estudio…", fr: "Chargement des derniers cas…", ja: "最新事例を読み込み中…", ko: "최신 사례 로딩 중…", ar: "جارٍ تحميل أحدث دراسات الحالة…" },
        "YouTube project video": { zh: "YouTube 项目视频", es: "Video del proyecto en YouTube", fr: "Vidéo du projet sur YouTube", ja: "YouTube プロジェクト動画", ko: "YouTube 프로젝트 영상", ar: "فيديو المشروع على YouTube" },
        "Previous": { zh: "上一篇", es: "Anterior", fr: "Précédent", ja: "前へ", ko: "이전", ar: "السابق" },
        "Next": { zh: "下一篇", es: "Siguiente", fr: "Suivant", ja: "次へ", ko: "다음", ar: "التالي" }
};
for (const [gk, gm] of Object.entries(UI_GLOSSARY)) {
    if (!RUNTIME_TRANSLATIONS[gk]) RUNTIME_TRANSLATIONS[gk] = {};
    Object.assign(RUNTIME_TRANSLATIONS[gk], gm);
}

const SUPPORTED_LANGS = ['en', 'zh', 'es', 'fr', 'ja', 'ko', 'ar'];
if (!SUPPORTED_LANGS.includes(currentLanguage)) currentLanguage = 'en';

// ---------------------------------------------------------------------------
// Static language URLs (/es/, /ar/, ...).
// Pages under a language prefix are translated at build time, so the runtime
// engine must not translate them again; the selector simply navigates between
// the language URLs of the same page.
// ---------------------------------------------------------------------------
const URL_LANG_PREFIX_RE = /^\/(zh|es|fr|ja|ko|ar)(?=\/|$)/;
const STATIC_LANG_PAGES = new Set(['', 'about', 'solutions', 'industries', 'case-studies', 'blog', 'contact', 'asrs-cost', 'search']);

function getUrlLanguage() {
    const match = URL_LANG_PREFIX_RE.exec(window.location.pathname || '');
    return match ? match[1] : '';
}

function getBasePath() {
    const pathname = window.location.pathname || '/';
    return pathname.replace(URL_LANG_PREFIX_RE, '') || '/';
}

function hasStaticLanguagePage(basePath) {
    const clean = String(basePath || '/').replace(/^\/+|\/+$/g, '');
    if (clean === '') return true;
    if (clean.includes('/')) return false;
    return STATIC_LANG_PAGES.has(clean);
}

function staticLanguageHref(lang) {
    const base = getBasePath();
    const suffix = base === '/' ? '/' : base;
    const target = lang === 'en' ? suffix : '/' + lang + suffix;
    return target + (window.location.search || '') + (window.location.hash || '');
}

// Pages without a static version in the target language must never be machine
// translated at runtime: the switcher sends the visitor to that language home page.
function languageHomeHref(lang) {
    return lang === "en" ? "/" : "/" + lang + "/";
}

const URL_LANGUAGE = getUrlLanguage();
// Every main page ships a static version per language, English included. On those
// pages the URL decides the language, so a remembered preference must never
// re-translate them - that is what made "switch to English" look broken.
const HAS_STATIC_LANGUAGE_PAGE = hasStaticLanguagePage(getBasePath());
const IS_STATIC_LANGUAGE_PAGE = Boolean(URL_LANGUAGE) || HAS_STATIC_LANGUAGE_PAGE;
if (URL_LANGUAGE) {
    currentLanguage = URL_LANGUAGE;
    try { localStorage.setItem(LANGUAGE_KEY, URL_LANGUAGE); } catch (e) {}
} else {
    // No URL language means the published English page: static pages are already
    // translated at build time, and every other page stays English on purpose.
    currentLanguage = 'en';
}
// Other scripts (app.js) must follow the language the page is really written in:
// the URL language, or English for every page without a language prefix.
window.__pageLanguage = URL_LANGUAGE || 'en';

const PREWARM_URL = '/translations-runtime.json';
let PREWARM_MAP = {};       // lang -> Map(en -> translated)
let PREWARM_PROMISE = null;
let RUNTIME_TRANSLATIONS_RAW = RUNTIME_TRANSLATIONS; // legacy name retained

const SESSION_CACHE = {};   // lang -> Map(normalizedEn -> translated)
const CACHE_STORAGE_KEY = 'asrs_i18n_cache_v1_';
for (const lang of SUPPORTED_LANGS) {
    SESSION_CACHE[lang] = new Map();
    PREWARM_MAP[lang] = new Map();
}
for (const [src, map] of Object.entries(RUNTIME_TRANSLATIONS)) {
    if (!map || typeof map !== 'object') continue;
    for (const [lang, val] of Object.entries(map)) {
        if (typeof val === 'string' && val && SUPPORTED_LANGS.includes(lang)) {
            SESSION_CACHE[lang].set(src.trim(), val);
        }
    }
}

// Restore compact session cache from sessionStorage (best-effort)
try {
    for (const lang of SUPPORTED_LANGS) {
        if (lang === 'en') continue;
        const raw = sessionStorage.getItem(CACHE_STORAGE_KEY + lang);
        if (raw) {
            const pairs = JSON.parse(raw);
            if (Array.isArray(pairs)) {
                for (const pair of pairs) {
                    if (Array.isArray(pair) && typeof pair[0] === 'string' && typeof pair[1] === 'string') {
                        SESSION_CACHE[lang].set(pair[0], pair[1]);
                    }
                }
            }
        }
    }
} catch (e) { /* storage unavailable or full */ }

let cacheSaveTimer = null;
function scheduleCachePersist() {
    if (cacheSaveTimer) return;
    cacheSaveTimer = setTimeout(() => {
        cacheSaveTimer = null;
        for (const lang of SUPPORTED_LANGS) {
            if (lang === 'en') continue;
            try {
                const entries = Array.from(SESSION_CACHE[lang].entries());
                const slice = entries.length > 1600 ? entries.slice(entries.length - 1600) : entries;
                sessionStorage.setItem(CACHE_STORAGE_KEY + lang, JSON.stringify(slice));
            } catch (e) { /* quota exceeded — ignore */ }
        }
    }, 1500);
}

function ensurePrewarmLoaded() {
    if (PREWARM_PROMISE) return PREWARM_PROMISE;
    PREWARM_PROMISE = fetch(PREWARM_URL, { credentials: 'same-origin' })
        .then(r => (r.ok ? r.json() : null))
        .then(data => {
            if (!data || !Array.isArray(data.strings)) return;
            const strings = data.strings;
            for (const lang of SUPPORTED_LANGS) {
                if (lang === 'en') continue;
                const arr = Array.isArray(data[lang]) ? data[lang] : null;
                if (!arr) continue;
                for (let i = 0; i < strings.length; i++) {
                    const en = strings[i];
                    const tr = arr[i];
                    const isEcho = tr && en && tr.trim().toLowerCase() === en.trim().toLowerCase() && en.includes(' ');
                    if (typeof en === 'string' && typeof tr === 'string' && tr.trim() && !isEcho) {
                        PREWARM_MAP[lang].set(en, tr);
                        if (!SESSION_CACHE[lang].has(en)) SESSION_CACHE[lang].set(en, tr);
                    }
                }
            }
        })
        .catch(() => {});
    return PREWARM_PROMISE;
}

function getCurrentPageKey() {
    const pathSegments = window.location.pathname.split('/').filter(Boolean);
    if (pathSegments.length > 1) return null;
    const filename = pathSegments[0] || 'index.html';
    const htmlToJsonKey = {
        'index.html': 'index',
        'index': 'index',
        'about.html': 'about',
        'about': 'about',
        'solutions.html': 'solutions',
        'solutions': 'solutions',
        'case-studies.html': 'case-studies',
        'case-studies': 'case-studies',
        'contact.html': 'contact',
        'contact': 'contact'
    };
    return htmlToJsonKey[filename.toLowerCase()] || null;
}

// site-upgrade.js declares its own global getCurrentPageKey() and loads after this
// file, so keep a private reference for the dictionary loader below.
const getTranslationPageKey = getCurrentPageKey;

function loadTranslationFile(fileName) {
    if (TRANSLATION_CACHE[fileName]) return Promise.resolve(TRANSLATION_CACHE[fileName]);
    const safeFileName = String(fileName || '').trim();
    if (!/^translations-[a-z0-9-]+\.json$/i.test(safeFileName)) return Promise.resolve(null);
    return fetch(`/${safeFileName}`)
        .then(response => (response.ok ? response.json() : null))
        .then(data => {
            if (data) TRANSLATION_CACHE[fileName] = data;
            return data;
        })
        .catch(() => null);
}

function mergeTranslationDict(lang, key, data) {
    if (!translations[lang]) translations[lang] = {};
    if (key) translations[lang][key] = data;
    else translations[lang] = { ...translations[lang], ...data };
}

async function loadTranslations() {
    try {
        const commonData = await loadTranslationFile('translations-common.json');
        if (commonData) {
            for (const lang of SUPPORTED_LANGS) mergeTranslationDict(lang, 'common', commonData);
        }
        const pageKey = getTranslationPageKey();
        if (pageKey) {
            const pageFile = `translations-${pageKey}.json`;
            const pageData = await loadTranslationFile(pageFile);
            if (pageData) for (const lang of SUPPORTED_LANGS) mergeTranslationDict(lang, pageKey, pageData);
        }
        if (currentLanguage !== 'en') await ensurePrewarmLoaded();
    } catch (error) {
        console.warn('Translation dictionary load warning:', error);
    }
}

// ===================== Universal DOM Translation Engine =====================

const SKIP_SELECTOR = '#lang-select, script, style, noscript, code, pre, textarea, svg, [data-i18n-skip]';
const BLOCK_TAGS_SELECTOR = 'h1, h2, h3, h4, h5, p, li, button';
const NESTED_BLOCK_SELECTOR = 'h1, h2, h3, h4, h5, p, ul, ol, div, section, article';

const BLOCK_MODE = new WeakMap();         // el -> 'whole' | 'mixed'
const BLOCK_SOURCE_TEXT = new WeakMap();  // el -> normalized English source
const BLOCK_SOURCE_HTML = new WeakMap();  // el -> original innerHTML before first whole overwrite
const BLOCK_LAST_WRITE = new WeakMap();   // el -> normalized text we last wrote (whole blocks)
const BLOCK_APPLIED = new WeakMap();      // el -> {src, lang}
const MANAGED_BLOCKS = new Set();         // active whole blocks for English restoration

const NODE_SOURCE = new WeakMap();        // text node -> normalized English source
const NODE_ORIG_RAW = new WeakMap();      // text node -> original raw text
const NODE_LAST_WRITE = new WeakMap();    // text node -> raw value we last wrote
const NODE_APPLIED = new WeakMap();       // text node -> {src, lang}
const TRACKED_NODES = new Set();          // active standalone tracked text nodes

const OPT_ORIG = new WeakMap();           // option -> original textContent
const INP_ORIG = new WeakMap();           // input/button -> original value

let inFlightBatches = 0;
let incrementalTimer = null;
let observerStarted = false;
let statusPillEl = null;

function normalizeKey(str) {
    return String(str || '').replace(/\s+/g, ' ').trim();
}

function isSkippableText(text) {
    const s = normalizeKey(text);
    if (!s || s.length < 2) return true;
    if (!/[A-Za-z]/.test(s)) return true;
    if (/^https?:\/\/\S+$/i.test(s) || /^www\./i.test(s)) return true;
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return true;
    if (/^(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{1,2},?\s+\d{4}$/i.test(s)) return true;
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return true;
    if (/^(?:[A-Z0-9]{1,5}(?:[-/][A-Z0-9]{1,5})?|[13][³3]\s?(?:ASRS|MACHINE)|13ASRS|13MACHINE|WhatsApp|YouTube|WeChat|LinkedIn|Facebook|Google|Instagram|TikTok)$/.test(s)) return true;
    return false;
}

function isElementSkipped(el) {
    if (!el || el.nodeType !== 1) return true;
    if (el.closest(SKIP_SELECTOR)) return true;
    return false;
}

function canBeWholeBlock(el) {
    const tag = el.tagName;
    if (!/^H[1-5]$|^P$|^LI$|^BUTTON$/.test(tag)) return false;
    if (tag === 'LI' && el.querySelector('ul, ol')) return false;
    if (el.querySelector('a, svg, img')) return false;
    if (el.querySelector(NESTED_BLOCK_SELECTOR)) return false;
    return true;
}

function lookupLocal(lang, src) {
    if (!src) return null;
    const direct = RUNTIME_TRANSLATIONS[src]?.[lang];
    if (typeof direct === 'string' && direct.trim()) return direct;
    const cached = SESSION_CACHE[lang]?.get(src);
    if (typeof cached === 'string' && cached.trim()) return cached;
    return null;
}

const RETRY_BACKOFF = new Map(); // lang|src -> timestamp when retry allowed
const IN_FLIGHT_STRINGS = new Map(); // lang|src -> true while a request for this string is active
let activePassPromise = null;
let activePassLang = null;
let pendingPassRequest = false;
let engineDomMutationDepth = 0;
let PRIORITY_SOURCES = new Set();
let langSwitchEpoch = 0;

function cacheRemoteTranslations(lang, sources, translationsArr) {
    const cache = SESSION_CACHE[lang];
    if (!cache) return;
    for (let i = 0; i < sources.length; i++) {
        const src = sources[i];
        const tr = translationsArr ? translationsArr[i] : null;
        const isEcho = tr && tr.trim().toLowerCase() === src.trim().toLowerCase() && src.includes(' ');
        if (typeof tr === 'string' && tr.trim() && !isEcho) {
            cache.set(src, tr);
            RETRY_BACKOFF.delete(`${lang}|${src}`);
        } else {
            // Unresolved or echo: cool down for 30s to avoid retry storms
            RETRY_BACKOFF.set(`${lang}|${src}`, Date.now() + 30000);
        }
    }
    scheduleCachePersist();
}

function showStatusPill(active) {
    try {
        if (active) {
            if (!statusPillEl) {
                statusPillEl = document.createElement('div');
                statusPillEl.setAttribute('data-i18n-skip', 'true');
                statusPillEl.style.cssText = 'position:fixed;right:18px;bottom:18px;z-index:99999;padding:7px 14px;border-radius:999px;background:rgba(15,23,42,.88);color:#fff;font:500 12px/1.4 system-ui,-apple-system,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.2);pointer-events:none;transition:opacity .2s ease;';
                document.body.appendChild(statusPillEl);
            }
            const labels = { zh: '正在翻译…', es: 'Traduciendo…', fr: 'Traduction…', ja: '翻訳中…', ko: '번역 중…', ar: 'جارٍ الترجمة…' };
            statusPillEl.textContent = labels[currentLanguage] || 'Translating…';
            statusPillEl.style.opacity = '1';
            statusPillEl.style.display = 'block';
        } else if (statusPillEl) {
            statusPillEl.style.display = 'none';
        }
    } catch (e) { /* ignore UI pill errors */ }
}

async function translateBatchRemote(lang, texts) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    try {
        const res = await fetch('/api/translate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            signal: controller.signal,
            body: JSON.stringify({ target: lang, texts })
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!data || !Array.isArray(data.translations)) throw new Error('Bad payload');
        return data.translations;
    } catch (e) {
        return null;
    } finally {
        clearTimeout(timeout);
    }
}

// Collect all translatable items and apply synchronously whatever is cached; return uncached normalized strings.
function collectAndApplyCached(lang) {
    PRIORITY_SOURCES = new Set();
    engineDomMutationDepth++;
    try {
        return _collectAndApplyCachedInner(lang);
    } finally {
        engineDomMutationDepth--;
    }
}

function _collectAndApplyCachedInner(lang) {
    const missing = new Set();
    if (!document.body) return missing;

    // 1. Select options (outside #lang-select — preserve option.value)
    const options = document.querySelectorAll('select:not(#lang-select) option');
    options.forEach(opt => {
        if (opt.closest(SKIP_SELECTOR)) return;
        if (!OPT_ORIG.has(opt)) OPT_ORIG.set(opt, opt.textContent);
        const orig = OPT_ORIG.get(opt);
        const src = normalizeKey(orig);
        if (lang === 'en') {
            if (opt.textContent !== orig) opt.textContent = orig;
            return;
        }
        if (isSkippableText(src)) return;
        const tr = lookupLocal(lang, src);
        if (tr) {
            if (opt.textContent !== tr) opt.textContent = tr;
        } else missing.add(src);
    });

    // 2. Input placeholders and submit button values
    document.querySelectorAll('input[placeholder]:not([type=hidden]), textarea[placeholder]').forEach(inp => {
        if (inp.closest(SKIP_SELECTOR)) return;
        if (!inp.dataset.i18nOrigPh) inp.dataset.i18nOrigPh = inp.getAttribute('placeholder') || '';
        const orig = inp.dataset.i18nOrigPh;
        const src = normalizeKey(orig);
        if (lang === 'en') {
            if (inp.getAttribute('placeholder') !== orig) inp.setAttribute('placeholder', orig);
            return;
        }
        if (isSkippableText(src)) return;
        const tr = lookupLocal(lang, src);
        if (tr && inp.getAttribute('placeholder') !== tr) inp.setAttribute('placeholder', tr);
        else if (!tr) missing.add(src);
    });

    document.querySelectorAll('input[type="submit"], input[type="button"]').forEach(inp => {
        if (inp.closest(SKIP_SELECTOR)) return;
        if (!INP_ORIG.has(inp)) INP_ORIG.set(inp, inp.value || '');
        const orig = INP_ORIG.get(inp);
        const src = normalizeKey(orig);
        if (lang === 'en') {
            if (inp.value !== orig) inp.value = orig;
            return;
        }
        if (isSkippableText(src)) return;
        const tr = lookupLocal(lang, src);
        if (tr && inp.value !== tr) inp.value = tr;
        else if (!tr) missing.add(src);
    });

    // 3. Blocks (whole-block translation where link-free)
    const allBlocks = [];
    if (document.body.matches && document.body.matches(BLOCK_TAGS_SELECTOR)) allBlocks.push(document.body);
    document.body.querySelectorAll(BLOCK_TAGS_SELECTOR).forEach(el => allBlocks.push(el));

    const wholeBlockSet = new Set();
    for (const el of allBlocks) {
        if (!el.isConnected || isElementSkipped(el)) continue;
        // Skip if nested inside another block handled as whole text
        let parentWhole = false;
        let p = el.parentElement;
        while (p && p !== document.body) {
            if (BLOCK_MODE.get(p) === 'whole' || (WHOLE_CANDIDATE(el, p))) { parentWhole = true; break; }
            p = p.parentElement;
        }
        if (parentWhole) continue;

        if (canBeWholeBlock(el)) {
            wholeBlockSet.add(el);
            if (BLOCK_MODE.get(el) !== 'whole') {
                // New or previously mixed/english-restored element: capture English original now (only safe if not currently holding translated whole text)
                if (BLOCK_MODE.get(el) !== 'whole') {
                    const rawText = el.textContent;
                    // If previously mixed (translated individual text nodes), restore them first
                    if (BLOCK_MODE.get(el) === 'mixed') {
                        restoreTextNodesWithin(el);
                        BLOCK_MODE.delete(el);
                    }
                    const freshText = el.textContent || rawText;
                    BLOCK_SOURCE_TEXT.set(el, normalizeKey(freshText));
                    BLOCK_SOURCE_HTML.set(el, el.innerHTML);
                    BLOCK_MODE.set(el, 'whole');
                    MANAGED_BLOCKS.add(el);
                }
            } else {
                // Already whole-mode: detect external overwrite by third-party scripts
                const currentNorm = normalizeKey(el.textContent);
                if (currentNorm !== BLOCK_LAST_WRITE.get(el)) {
                    BLOCK_SOURCE_TEXT.set(el, currentNorm);
                    BLOCK_SOURCE_HTML.set(el, el.innerHTML);
                    BLOCK_LAST_LANG_RESET(el);
                    BLOCK_APPLIED.delete(el);
                }
            }

            const src = BLOCK_SOURCE_TEXT.get(el);
            if (lang === 'en') {
                const origHtml = BLOCK_SOURCE_HTML.get(el);
                if (origHtml !== undefined && el.innerHTML !== origHtml) el.innerHTML = origHtml;
                BLOCK_MODE.delete(el);
                MANAGED_BLOCKS.delete(el);
                BLOCK_APPLIED.delete(el);
                continue;
            }
            if (!src || isSkippableText(src)) continue;
            const applied = BLOCK_APPLIED.get(el);
            if (applied && applied.src === src && applied.lang === lang) continue;

            const tr = lookupLocal(lang, src);
            if (tr) {
                if (el.textContent !== tr) el.textContent = tr;
                BLOCK_LAST_WRITE.set(el, normalizeKey(el.textContent));
                BLOCK_APPLIED.set(el, { src, lang });
            } else {
                missing.add(src);
                try {
                    const r = el.getBoundingClientRect();
                    if (r.top < window.innerHeight * 1.6 && r.bottom > -100) PRIORITY_SOURCES.add(src);
                } catch (e) {}
            }
        } else {
            // Mixed block: previously whole -> restore innerHTML once so links/text nodes are tracked cleanly
            if (BLOCK_MODE.get(el) === 'whole') {
                const origHtml = BLOCK_SOURCE_HTML.get(el);
                if (origHtml !== undefined) el.innerHTML = origHtml;
                BLOCK_MODE.delete(el);
                MANAGED_BLOCKS.delete(el);
                BLOCK_APPLIED.delete(el);
            }
            BLOCK_MODE.set(el, 'mixed');
        }
    }

    // Prune disconnected tracked blocks occasionally
    if (MANAGED_BLOCKS.size > 400) {
        for (const el of MANAGED_BLOCKS) if (!el.isConnected) MANAGED_BLOCKS.delete(el);
    }

    // 4. Standalone text nodes (labels, spans, badges, mixed paragraphs around links, nav links, etc.)
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
            if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
            const parent = node.parentElement;
            if (!parent) return NodeFilter.FILTER_REJECT;
            if (parent.closest(SKIP_SELECTOR)) return NodeFilter.FILTER_REJECT;
            if (parent.closest('option')) return NodeFilter.FILTER_REJECT; // options handled above
            // Skip text nodes inside any whole-mode block (active on current DOM)
            let p = parent;
            while (p) {
                if (BLOCK_MODE.get(p) === 'whole' && (MANAGED_BLOCKS.has(p) || lang === 'en')) {
                    if (MANAGED_BLOCKS.has(p)) return NodeFilter.FILTER_REJECT;
                }
                if (wholeBlockSet.has(p) || BLOCK_MODE.get(p) === 'whole') return NodeFilter.FILTER_REJECT;
                p = p.parentElement;
            }
            return NodeFilter.FILTER_ACCEPT;
        }
    });

    let n;
    while ((n = walker.nextNode())) {
        const raw = n.nodeValue;
        const rawNorm = normalizeKey(raw);
        if (!NODE_SOURCE.has(n)) {
            NODE_SOURCE.set(n, rawNorm);
            NODE_ORIG_RAW.set(n, raw);
        } else if (NODE_LAST_WRITE.has(n) && raw !== NODE_LAST_WRITE.get(n)) {
            // External script rewrote node text
            NODE_SOURCE.set(n, rawNorm);
            NODE_ORIG_RAW.set(n, raw);
            NODE_APPLIED.delete(n);
        }

        if (lang === 'en') {
            const origRaw = NODE_ORIG_RAW.get(n);
            if (NODE_LAST_WRITE.has(n) && raw !== origRaw) n.nodeValue = origRaw;
            NODE_LAST_WRITE.delete(n);
            NODE_APPLIED.delete(n);
            TRACKED_NODES.delete(n);
            continue;
        }

        TRACKED_NODES.add(n);
        const src = NODE_SOURCE.get(n);
        if (!src || isSkippableText(src)) continue;
        const applied = NODE_APPLIED.get(n);
        if (applied && applied.src === src && applied.lang === lang) continue;

        const tr = lookupLocal(lang, src);
        if (tr) {
            const lead = raw.match(/^\s*/)?.[0] || '';
            const trail = raw.match(/\s*$/)?.[0] || '';
            const val = lead + tr + trail;
            if (n.nodeValue !== val) n.nodeValue = val;
            NODE_LAST_WRITE.set(n, val);
            NODE_APPLIED.set(n, { src, lang });
        } else {
            missing.add(src);
        }
    }

    if (lang === 'en' && TRACKED_NODES.size) TRACKED_NODES.clear();
    return missing;
}

function WHOLE_CANDIDATE(childEl, ancestorEl) {
    return false; // conservative: rely on BLOCK_MODE for explicit whole blocks
}
function BLOCK_LAST_LANG_RESET(el) { BLOCK_LAST_WRITE.delete(el); }

function restoreTextNodesWithin(rootEl) {
    if (!rootEl || !rootEl.querySelectorAll) return;
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
    const list = [];
    while (walker.nextNode()) list.push(walker.currentNode);
    for (const node of list) {
        if (NODE_ORIG_RAW.has(node) && NODE_LAST_WRITE.has(node)) {
            node.nodeValue = NODE_ORIG_RAW.get(node);
            NODE_LAST_WRITE.delete(node);
            NODE_APPLIED.delete(node);
            TRACKED_NODES.delete(node);
        }
    }
}

async function runTranslationPass(lang, batchSize = 12, concurrency = 3, epoch = langSwitchEpoch) {
    if (currentLanguage !== lang || lang === 'en') return;
    // Single-flight: merge concurrent triggers into at most one follow-up pass
    if (activePassPromise) {
        if (activePassLang === lang) {
            pendingPassRequest = true;
            return activePassPromise;
        }
    }

    const runLoop = async () => {
        do {
            pendingPassRequest = false;
            activePassLang = lang;
            if (currentLanguage !== lang) break;
            const missingSet = collectAndApplyCached(lang);
            const now = Date.now();
            const sources = Array.from(missingSet).filter(s => {
                if (!s || s.length > 2300) return false;
                const key = `${lang}|${s}`;
                if (IN_FLIGHT_STRINGS.has(key)) return false;
                const until = RETRY_BACKOFF.get(key);
                return !until || until <= now;
            });
            // Viewport-first ordering so content the user is looking at translates first
            sources.sort((a, b) => (PRIORITY_SOURCES.has(b) ? 1 : 0) - (PRIORITY_SOURCES.has(a) ? 1 : 0));
            if (sources.length) {
                const batches = [];
                for (let i = 0; i < sources.length; i += batchSize) batches.push(sources.slice(i, i + batchSize));
                for (const b of batches) for (const s of b) IN_FLIGHT_STRINGS.set(`${lang}|${s}`, true);

                showStatusPill(true);
                let nextIndex = 0;
                async function worker() {
                    while (nextIndex < batches.length) {
                        const batch = batches[nextIndex++];
                        let trs = null;
                        try {
                            trs = await translateBatchRemote(lang, batch);
                        } finally {
                            for (const s of batch) IN_FLIGHT_STRINGS.delete(`${lang}|${s}`);
                        }
                        if (currentLanguage === lang && epoch === langSwitchEpoch) {
                            cacheRemoteTranslations(lang, batch, trs);
                            if (trs) collectAndApplyCached(lang);
                        }
                    }
                }
                await Promise.all(Array.from({ length: Math.min(concurrency, batches.length) }, worker));
                if (currentLanguage === lang) collectAndApplyCached(lang);
            }
            // Continue loop only if new missing strings arrived from late DOM updates during this pass
            // (and they are not in-flight or in backoff — filter runs next iteration)
            if (!pendingPassRequest) {
                // Check if any uncached, non-backoff, non-inflight strings remain (e.g. DOM updated mid-pass)
                const remain = collectAndApplyCached(lang);
                const now2 = Date.now();
                for (const s of remain) {
                    const k = `${lang}|${s}`;
                    if (s && s.length <= 2300 && !IN_FLIGHT_STRINGS.has(k) && (!RETRY_BACKOFF.has(k) || RETRY_BACKOFF.get(k) <= now2)) {
                        pendingPassRequest = true;
                        break;
                    }
                }
            }
        } while (pendingPassRequest && currentLanguage === lang && epoch === langSwitchEpoch);
    };

    activePassPromise = runLoop().finally(() => {
        activePassPromise = null;
        activePassLang = null;
        if (currentLanguage !== 'en' && typeof checkQueueIdle === 'function') checkQueueIdle();
    });
    return activePassPromise;
}

function checkQueueIdle() {
    // Only hide pill when nothing remains queued/in-flight and no follow-up pass is pending
    if (!activePassPromise && IN_FLIGHT_STRINGS.size === 0 && !incrementalTimer) showStatusPill(false);
}

function scheduleIncrementalTranslation() {
    if (currentLanguage === 'en') {
        // Still restore on external rewrite if switched back while old text exists? keep cheap
        return;
    }
    const lang = currentLanguage;
    if (incrementalTimer) clearTimeout(incrementalTimer);
    incrementalTimer = setTimeout(() => {
        incrementalTimer = null;
        if (currentLanguage === lang && lang !== 'en') {
            runTranslationPass(lang);
        }
    }, 180);
}

function applyCurrentLanguageToDom(lang) {
    document.documentElement.lang = lang;
    if (lang === 'ar') document.documentElement.setAttribute('dir', 'rtl');
    else document.documentElement.removeAttribute('dir');
    const selects = document.querySelectorAll('#lang-select');
    selects.forEach(sel => { if (sel.value !== lang) sel.value = lang; });
}

function translatePage() {
    document.documentElement.classList.remove('i18n-pending');
    applyCurrentLanguageToDom(currentLanguage);
    if (IS_STATIC_LANGUAGE_PAGE) return;

    // Legacy data-i18n support (for elements/pages that do define keys)
    const dict = translations[currentLanguage];
    if (currentLanguage !== 'en' && dict) {
        document.querySelectorAll('[data-i18n]').forEach(el => {
            const key = el.getAttribute('data-i18n');
            const value = typeof getNestedValue === 'function' ? getNestedValue(dict, key) : undefined;
            if (typeof value === 'string' && value) el.textContent = value;
        });
    }

    if (currentLanguage !== 'en') {
        ensurePrewarmLoaded().then(() => {
            if (currentLanguage !== 'en') runTranslationPass(currentLanguage);
        });
        runTranslationPass(currentLanguage);
    } else {
        collectAndApplyCached('en');
    }
}

async function switchLanguage(lang) {
    lang = String(lang || 'en').toLowerCase();
    if (!SUPPORTED_LANGS.includes(lang)) lang = 'en';

    // This page has no static version in the target language. Machine translating
    // it would publish unverified content, so go to the language home page instead.
    if (!hasStaticLanguagePage(getBasePath())) {
        try { localStorage.setItem(LANGUAGE_KEY, lang); } catch (e) {}
        if (lang === 'en') return;
        window.location.href = languageHomeHref(lang);
        return;
    }

    // Main pages exist as static language URLs: navigate instead of translating.
    if (hasStaticLanguagePage(getBasePath())) {
        // Remember the explicit choice so pages without a static language version follow it.
        try { localStorage.setItem(LANGUAGE_KEY, lang); } catch (e) {}
        if (lang === URL_LANGUAGE || (lang === 'en' && !URL_LANGUAGE)) return;
        window.location.href = staticLanguageHref(lang);
        return;
    }

    currentLanguage = lang;
    langSwitchEpoch++;
    pendingPassRequest = false;
    if (incrementalTimer) { clearTimeout(incrementalTimer); incrementalTimer = null; }
    try { localStorage.setItem('siteLanguage', lang); } catch (e) {}
    applyCurrentLanguageToDom(lang);
    document.documentElement.classList.add('i18n-switching');

    // Sync immediate pass (local curated dict + session cache)
    collectAndApplyCached(lang);

    if (lang !== 'en') {
        // Apply prewarmed dictionary as soon as available, then translate everything else
        ensurePrewarmLoaded().then(() => {
            if (currentLanguage === lang) collectAndApplyCached(lang);
        });
        await runTranslationPass(lang, 12, 3, langSwitchEpoch);
    } else {
        showStatusPill(false);
        // Restore all mixed-block text nodes & any tracked nodes
        for (const n of Array.from(TRACKED_NODES)) {
            if (!n.isConnected) { TRACKED_NODES.delete(n); continue; }
        }
        collectAndApplyCached('en');
    }
    if (currentLanguage === lang) document.documentElement.classList.remove('i18n-switching');
}

function translateRuntimeText(text, lang) {
    const target = lang || currentLanguage;
    if (!text || target === 'en') return text;
    const src = normalizeKey(text);
    return lookupLocal(target, src) || text;
}

function translateRuntimeAttribute(text, lang) {
    return translateRuntimeText(text, lang);
}

function applyRuntimeTranslations(root) {
    // Called by site-upgrade.js and app.js after dynamic DOM updates.
    // Keep synchronous semantics for immediate cached translations, then async for the rest.
    if (!IS_STATIC_LANGUAGE_PAGE) {
        try {
            collectAndApplyCached(currentLanguage);
            scheduleIncrementalTranslation();
        } catch (e) {
            // Never break page rendering due to translation issues
        }
    }
    if (typeof window.__refreshActiveNav === 'function') {
        try {
            window.__refreshActiveNav();
            setTimeout(window.__refreshActiveNav, 1500);
        } catch (e) {
            // Navigation highlight is cosmetic; never break translations.
        }
    }
}

window.translateRuntimeText = translateRuntimeText;
window.applyRuntimeTranslations = applyRuntimeTranslations;

function startTranslationObserver() {
    if (IS_STATIC_LANGUAGE_PAGE) return;
    if (observerStarted || !document.body || typeof MutationObserver === 'undefined') return;
    observerStarted = true;
    let moDebounceTimer = null;
    const observer = new MutationObserver(mutations => {
        if (engineDomMutationDepth > 0) return; // ignore synchronous engine rewrites
        let shouldSchedule = false;
        for (const m of mutations) {
            if (m.type === 'characterData') continue; // we never listen to characterData; ignore anyway
            if (!m.addedNodes || !m.addedNodes.length) continue;
            // Only react when actual ELEMENT nodes are inserted (new cards, modules, buttons),
            // NOT when engine replaces textContent (which inserts Text nodes nodeType===3).
            for (const node of m.addedNodes) {
                if (node.nodeType !== 1) continue;
                if (node.getAttribute && node.getAttribute('data-i18n-skip') === 'true') continue;
                if (node.closest && node.closest('[data-i18n-skip],#lang-select')) continue;
                shouldSchedule = true;
                break;
            }
            if (shouldSchedule) break;
        }
        if (shouldSchedule) {
            try { collectAndApplyCached(currentLanguage); } catch (e) {}
            if (currentLanguage !== 'en') scheduleIncrementalTranslation();
        }
    });
    observer.observe(document.body, { childList: true, subtree: true });
}

// Initialize as early as possible (script is loaded with defer)
applyCurrentLanguageToDom(currentLanguage);
document.documentElement.classList.remove('i18n-pending');
if (IS_STATIC_LANGUAGE_PAGE) {
    // Already translated at build time — nothing to do.
}
// Pages without a static language version stay in English: no observer, no
// runtime translation pass. The language switcher takes the visitor to the
// language home page when a translation does not exist.
