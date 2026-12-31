import type { AssessmentFramework } from "./school-data";

export type CdcCurriculumLesson = {
  lesson: string;
  outcomes: string[];
};

export type CdcCurriculumSubject = {
  subject: string;
  lessons: CdcCurriculumLesson[];
};

// These concise labels are seeded from the official CDC curriculum and assessment
// documents. Schools can still use "Custom / अन्य" for a locally approved lesson.
export const CDC_CUSTOM_LESSON = "Custom lesson / अन्य";
export const CDC_CUSTOM_OUTCOME = "Custom learning outcome / अन्य";

export const CDC_FRAMEWORK_LABELS: Record<AssessmentFramework, string> = {
  "grades-1-3": "CDC कक्षा १–३",
  "grades-4-5": "CDC कक्षा ४–५",
};

export const CDC_FRAMEWORK_DESCRIPTIONS: Record<AssessmentFramework, string> = {
  "grades-1-3": "कक्षा १–३: theme-based continuous assessment, Regular Assessment र AARC",
  "grades-4-5": "कक्षा ४–५: subject-based formative and continuous assessment, project/performance र monthly progress",
};

export const CDC_CURRICULUM: Record<AssessmentFramework, CdcCurriculumSubject[]> = {
  "grades-1-3": [
    {
      subject: "English",
      lessons: [
        { lesson: "Alphabet", outcomes: ["Identify and discriminate sounds", "Blend sounds in simple one-syllable words", "Recognize and produce rhyming words", "Read small and capital letters", "Form lower- and upper-case letters"] },
        { lesson: "Me and my family", outcomes: ["Give basic personal information", "Ask and answer short, simple questions", "Read words and short sentences", "Write simple phrases and sentences"] },
        { lesson: "My Daily Life", outcomes: ["Recognize and comprehend simple expressions", "Pronounce grade-appropriate words", "Read simple sentences and short paragraphs", "Use correct spelling"] },
        { lesson: "Our School", outcomes: ["Respond to simple commands and questions", "Participate in short classroom conversations", "Retrieve specific information from simple sentences", "Write familiar words and phrases"] },
        { lesson: "Our Environment", outcomes: ["Name people, objects and places", "Describe familiar objects with adjectives", "Read for specific information", "Complete simple comprehension tasks"] },
        { lesson: "My Belongings", outcomes: ["Use familiar words in spoken interaction", "Read familiar words with visual support", "Write simple sentences independently", "Demonstrate good handwriting"] },
        { lesson: "Our Culture", outcomes: ["Talk about familiar cultural events", "Understand and use common cultural vocabulary", "Read short texts about culture", "Write simple sentences about a cultural practice"] },
        { lesson: "Communication Technology and Market", outcomes: ["Name common communication devices and market items", "Use polite expressions in simple transactions", "Follow simple written signs and instructions", "Write a short list or simple message"] },
        { lesson: "Fruits and Vegetables", outcomes: ["Identify and describe familiar fruits and vegetables", "Express likes and dislikes in simple English", "Read labels and short descriptions", "Write familiar words and simple sentences"] },
        { lesson: "Hobbies and Interests", outcomes: ["Talk about familiar hobbies and interests", "Ask and answer simple preference questions", "Understand short texts about activities", "Write a few connected sentences"] },
        { lesson: "Birds and Animals", outcomes: ["Name and describe common birds and animals", "Understand simple factual descriptions", "Read for key information", "Write simple descriptions using familiar vocabulary"] },
      ],
    },
    {
      subject: "नेपाली भाषा",
      lessons: [
        { lesson: "श्रवण तथा बोलाइ", outcomes: ["ध्यानपूर्वक सुनेर मुख्य अर्थ भन्न", "सोधिएका प्रश्नको मौखिक उत्तर दिन", "आफ्नो अनुभव र विचार सरल भाषामा व्यक्त गर्न"] },
        { lesson: "वर्ण तथा शब्द", outcomes: ["वर्ण र मात्रा पहिचान गर्न", "शब्द शुद्धसँग पढ्न", "शब्दको अर्थ सन्दर्भअनुसार भन्न"] },
        { lesson: "पठन", outcomes: ["सरल पाठ शुद्धसँग पढ्न", "पाठबाट मुख्य सूचना पहिचान गर्न", "पढेको विषय आफ्नै भाषामा भन्न"] },
        { lesson: "लेखन", outcomes: ["अक्षर र शब्द सफासँग लेख्न", "सरल वाक्य निर्माण गर्न", "चित्र वा अनुभवका आधारमा छोटो लेख लेख्न"] },
      ],
    },
    {
      subject: "गणित",
      lessons: [
        { lesson: "संख्या र गणना", outcomes: ["वस्तु गनेर संख्या लेख्न", "संख्याको क्रम र स्थानमान पहिचान गर्न", "संख्या तुलना र क्रम मिलाउन"] },
        { lesson: "जोड र घटाउ", outcomes: ["सरल जोड र घटाउ गर्न", "दैनिक जीवनका शब्द समस्या समाधान गर्न", "समाधानको प्रक्रिया मौखिक रूपमा व्याख्या गर्न"] },
        { lesson: "गुणन र भाग", outcomes: ["समूह बनाएर गुणनको अर्थ बुझाउन", "समान बाँडफाँटबाट भागको अर्थ बुझाउन", "सरल गुणन र भागका तथ्य प्रयोग गर्न"] },
        { lesson: "मापन र ज्यामिति", outcomes: ["लम्बाइ, तौल र क्षमताको अनुमान गर्न", "आकार र आकृति पहिचान गर्न", "तालिका वा चित्रबाट सूचना पढ्न"] },
      ],
    },
    {
      subject: "हाम्रो सेरोफेरो",
      lessons: [
        { lesson: "म र मेरो परिवार", outcomes: ["आफू र परिवारका सदस्यबारे बताउन", "स्वास्थ्य र सुरक्षाका आधारभूत अभ्यास गर्न", "परिवारमा आफ्नो जिम्मेवारी पहिचान गर्न"] },
        { lesson: "विद्यालय र समुदाय", outcomes: ["विद्यालयका नियम र सेवाहरू बताउन", "समुदायका व्यक्ति तथा संस्थाको भूमिका पहिचान गर्न", "सहकार्य र सम्मानको व्यवहार देखाउन"] },
        { lesson: "प्रकृति र वातावरण", outcomes: ["जीवित र निर्जीव वस्तु छुट्याउन", "स्थानीय वनस्पति र जनावर पहिचान गर्न", "वातावरण संरक्षणका उपाय अपनाउन"] },
        { lesson: "समय, स्थान र हाम्रो संस्कृति", outcomes: ["दैनिक समय र घटनाको क्रम बताउन", "स्थानीय चाडपर्व र संस्कृतिको सम्मान गर्न", "सरल नक्सा, संकेत वा दिशाको प्रयोग गर्न"] },
        { lesson: "स्वास्थ्य र सरसफाइ", outcomes: ["व्यक्तिगत सरसफाइका अभ्यास गर्न", "स्वस्थ खाना र सुरक्षित पानीको महत्व बताउन", "सुरक्षित व्यवहार अपनाउन"] },
        { lesson: "हाम्रो काम र प्रविधि", outcomes: ["समुदायका विभिन्न काम पहिचान गर्न", "स्थानीय सीप र साधनको सम्मान गर्न", "प्रविधिको सुरक्षित र जिम्मेवार प्रयोग गर्न"] },
      ],
    },
  ],
  "grades-4-5": [
    {
      subject: "नेपाली",
      lessons: [
        { lesson: "श्रवण तथा संवाद", outcomes: ["सुनेको विषयको मुख्य विचार पहिचान गर्न", "सन्दर्भअनुसार प्रश्न र उत्तर गर्न", "शिष्ट र स्पष्ट संवाद गर्न"] },
        { lesson: "पठन बोध", outcomes: ["विभिन्न पाठको आशय पहिचान गर्न", "मुख्य र सहायक सूचना छुट्याउन", "पाठको सारांश र प्रतिक्रिया लेख्न"] },
        { lesson: "व्याकरण तथा शब्दभण्डार", outcomes: ["शब्दकोश तथा सन्दर्भबाट अर्थ पत्ता लगाउन", "वाक्यमा व्याकरणिक संरचना प्रयोग गर्न", "शुद्ध र सुसंगत भाषा प्रयोग गर्न"] },
        { lesson: "सिर्जनात्मक लेखन", outcomes: ["अनुभव, सूचना वा कल्पनामा आधारित लेख लेख्न", "अनुच्छेदलाई क्रमबद्ध र स्पष्ट बनाउन", "आफ्नो लेख पुनरावलोकन गरी सुधार गर्न"] },
        { lesson: "कथा, कविता र लोकसाहित्य", outcomes: ["कथा वा कविताको भाव पहिचान गर्न", "पात्र, घटना र परिवेशबारे प्रतिक्रिया दिन", "सिर्जनात्मक रूपमा पुनर्कथन वा प्रस्तुति गर्न"] },
        { lesson: "सूचना तथा व्यवहारिक लेखन", outcomes: ["सूचनाबाट आवश्यक तथ्य टिपोट गर्न", "निमन्त्रणा, सूचना वा छोटो पत्र लेख्न", "लेखिएको सामग्री उद्देश्यअनुसार मिलाउन"] },
      ],
    },
    {
      subject: "English",
      lessons: [
        { lesson: "Listening and speaking", outcomes: ["Understand the main message of spoken English", "Participate in short conversations", "Ask and answer a range of questions"] },
        { lesson: "Reading comprehension", outcomes: ["Read age-appropriate texts with understanding", "Identify main ideas and specific information", "Infer meaning from context"] },
        { lesson: "Grammar and vocabulary", outcomes: ["Use common grammatical structures accurately", "Use vocabulary in meaningful contexts", "Apply spelling and punctuation conventions"] },
        { lesson: "Writing", outcomes: ["Write connected sentences and paragraphs", "Organize ideas for a familiar purpose", "Revise writing using feedback"] },
      ],
    },
    {
      subject: "गणित",
      lessons: [
        { lesson: "संख्या र चार आधारभूत क्रिया", outcomes: ["स्थानमान र संख्याको सम्बन्ध प्रयोग गर्न", "चार आधारभूत क्रिया सही तरिकाले गर्न", "दैनिक जीवनका समस्या समाधान गर्न"] },
        { lesson: "भिन्न, दशमलव र प्रतिशत", outcomes: ["भिन्नलाई चित्र वा संख्याबाट देखाउन", "दशमलव र भिन्नबीच सम्बन्ध बताउन", "सरल प्रतिशत समस्या समाधान गर्न"] },
        { lesson: "ज्यामिति र मापन", outcomes: ["रेखा, कोण र आकृति वर्गीकरण गर्न", "परिमाप र क्षेत्रफल निकाल्न", "उचित एकाइ प्रयोग गरी मापन गर्न"] },
        { lesson: "तथ्याङ्क र बीजगणितीय सोच", outcomes: ["तालिका र चित्रबाट तथ्याङ्क व्याख्या गर्न", "क्रम र ढाँचामा नियम पहिचान गर्न", "सरल अज्ञात संख्या वा सम्बन्ध पत्ता लगाउन"] },
        { lesson: "अनुपात, दशमलव र दैनिक गणना", outcomes: ["दशमलवलाई दैनिक मापन र पैसामा प्रयोग गर्न", "सरल अनुपात र समानुपात बुझाउन", "अनुमान गरी उत्तरको उचितता जाँच गर्न"] },
        { lesson: "समस्या समाधान र गणितीय तर्क", outcomes: ["समस्या बुझेर आवश्यक तथ्य छुट्याउन", "विभिन्न रणनीतिबाट समाधान खोज्न", "समाधानको तर्क मौखिक वा लिखित रूपमा देखाउन"] },
      ],
    },
    {
      subject: "विज्ञान तथा प्रविधि",
      lessons: [
        { lesson: "जीव र तिनको वातावरण", outcomes: ["जीवका आधारभूत विशेषता बताउन", "जीव र वातावरणबीचको सम्बन्ध व्याख्या गर्न", "स्थानीय जैविक विविधताको संरक्षण गर्न"] },
        { lesson: "पदार्थ र ऊर्जा", outcomes: ["पदार्थका अवस्था र गुण पहिचान गर्न", "ऊर्जाका स्रोत र प्रयोग बताउन", "सरल परीक्षणबाट निष्कर्ष निकाल्न"] },
        { lesson: "बल, गति र सरल प्रविधि", outcomes: ["बलका सामान्य प्रभाव देखाउन", "गति र दूरीको सरल तुलना गर्न", "दैनिक जीवनका प्रविधि सुरक्षित रूपमा प्रयोग गर्न"] },
        { lesson: "पृथ्वी, मौसम र अन्तरिक्ष", outcomes: ["मौसमका तत्व अवलोकन गरी अभिलेख राख्न", "पृथ्वी र सूर्यको सम्बन्धको सामान्य वर्णन गर्न", "प्राकृतिक विपद्‌बाट बच्ने उपाय बताउन"] },
        { lesson: "स्वास्थ्य र जीवन प्रक्रिया", outcomes: ["मानव शरीरका आधारभूत अङ्ग र काम बताउन", "स्वस्थ जीवनशैलीका अभ्यास गर्न", "रोगबाट बच्ने उपाय अपनाउन"] },
        { lesson: "वातावरण र दिगोपन", outcomes: ["प्रदूषणका कारण र असर पहिचान गर्न", "फोहोर छुट्याउने र पुनःप्रयोग गर्ने अभ्यास गर्न", "स्थानीय वातावरण संरक्षणको योजना बनाउन"] },
      ],
    },
    {
      subject: "सामाजिक अध्ययन",
      lessons: [
        { lesson: "परिवार, विद्यालय र समुदाय", outcomes: ["परिवार र समुदायका भूमिका बताउन", "अधिकार र जिम्मेवारी व्यवहारमा देखाउन", "विविधता र सहअस्तित्वको सम्मान गर्न"] },
        { lesson: "स्थानीय भूगोल र स्रोत", outcomes: ["स्थानीय स्थान र स्रोतको पहिचान गर्न", "नक्सा, दिशा र संकेतको प्रयोग गर्न", "प्राकृतिक स्रोतको दिगो उपयोग सुझाउन"] },
        { lesson: "संस्कृति, इतिहास र नागरिकता", outcomes: ["स्थानीय संस्कृति र सम्पदाको संरक्षण गर्न", "समुदायका ऐतिहासिक घटनाबारे जानकारी दिन", "लोकतान्त्रिक व्यवहार र सहकार्य देखाउन"] },
        { lesson: "स्वास्थ्य, वातावरण र सामाजिक व्यवहार", outcomes: ["स्वस्थ र सुरक्षित जीवनशैली अपनाउन", "सामाजिक समस्या पहिचान गरी समाधानका उपाय सुझाउन", "वातावरणीय जिम्मेवारी पूरा गर्न"] },
        { lesson: "नेपालको भूगोल र प्राकृतिक सम्पदा", outcomes: ["नेपालका भौगोलिक क्षेत्रको सामान्य परिचय दिन", "प्राकृतिक सम्पदा र उपयोगबीच सम्बन्ध बताउन", "सम्पदा संरक्षणका उपाय प्रस्ताव गर्न"] },
        { lesson: "अर्थोपार्जन, श्रम र सहकार्य", outcomes: ["स्थानीय आर्थिक गतिविधि पहिचान गर्न", "श्रमको सम्मान र सहकार्यको व्यवहार देखाउन", "स्रोतको जिम्मेवार उपयोग गर्न"] },
      ],
    },
    {
      subject: "स्वास्थ्य/शारीरिक/सिर्जनात्मक",
      lessons: [
        { lesson: "व्यक्तिगत स्वास्थ्य र सुरक्षा", outcomes: ["व्यक्तिगत सरसफाइका अभ्यास गर्न", "सुरक्षित व्यवहार र प्राथमिक उपचारका आधार बताउन", "स्वास्थ्यसम्बन्धी सही निर्णय गर्न"] },
        { lesson: "शारीरिक व्यायाम र खेल", outcomes: ["आधारभूत शारीरिक सीप प्रदर्शन गर्न", "नियम र निष्पक्ष खेलको पालना गर्न", "नियमित शारीरिक गतिविधिको महत्व बताउन"] },
        { lesson: "कला, सिर्जना र अभिव्यक्ति", outcomes: ["दृश्य वा प्रदर्शन कलाका आधारभूत तत्व प्रयोग गर्न", "स्थानीय सामग्रीबाट सिर्जनात्मक काम गर्न", "आफ्नो सिर्जनाबारे प्रक्रिया र विचार प्रस्तुत गर्न"] },
        { lesson: "पोषण र मानसिक स्वास्थ्य", outcomes: ["सन्तुलित आहारका आधार बताउन", "भावना र तनाव व्यवस्थापनका स्वस्थ उपाय अपनाउन", "मद्दत आवश्यक हुँदा विश्वासिलो व्यक्तिसँग कुरा गर्न"] },
        { lesson: "संगीत, नृत्य र स्थानीय कला", outcomes: ["ताल, लय वा चालको आधारभूत प्रयोग गर्न", "स्थानीय कला र संस्कृतिको सम्मान गर्न", "समूहमा सिर्जनात्मक प्रस्तुति गर्न"] },
      ],
    },
  ],
};

export function getCdcSubjectCatalog(framework: AssessmentFramework, subject: string) {
  const legacySubject = subject === "सामाजिक अध्ययन तथा मानवमूल्य शिक्षा"
    ? "सामाजिक अध्ययन"
    : subject === "स्वास्थ्य, शारीरिक तथा सिर्जनात्मक कला"
      ? "स्वास्थ्य/शारीरिक/सिर्जनात्मक"
      : subject;
  return CDC_CURRICULUM[framework].find((item) => item.subject === subject || item.subject === legacySubject);
}

export function getCdcLessons(framework: AssessmentFramework, subject: string) {
  return getCdcSubjectCatalog(framework, subject)?.lessons ?? [];
}

export function getCdcOutcomes(framework: AssessmentFramework, subject: string, lesson: string) {
  return getCdcLessons(framework, subject).find((item) => item.lesson === lesson)?.outcomes ?? [];
}
