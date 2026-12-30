/**
 * ============================================================================
 * BLOG DE PSICOENCUENTRO - BASE DE DATOS DE ARTÍCULOS
 * ============================================================================
 * 
 * ¿CÓMO AGREGAR UN NUEVO ARTÍCULO?
 * ----------------------------------------------------------------------------
 * Para publicar una nueva entrada en el blog, simplemente copia uno de los bloques
 * siguientes, pégalo al principio del arreglo BLOG_POSTS y completa los campos:
 * 
 * {
 *   id: "mi-nuevo-articulo",               // Identificador único (sin espacios ni tildes)
 *   title: "Título de tu artículo",         // Título llamativo
 *   category: "Neurociencias",              // Categoría (ej: Ansiedad, Bienestar, Relaciones, etc.)
 *   readTime: "5 min de lectura",           // Tiempo estimado de lectura
 *   date: "Octubre 2026",                   // Fecha de publicación
 *   author: "Equipo Psicoencuentro",        // Autor o nombre del psicólogo
 *   summary: "Breve resumen de 2 líneas...",// Lo que se verá en la tarjeta del blog
 *   content: [                              // Párrafos del artículo
 *     "Primer párrafo del contenido...",
 *     "Segundo párrafo del contenido...",
 *   ],
 *   references: [                           // Citas bibliográficas (opcional)
 *     "Apellido, A. (Año). Título del estudio. Revista Científica, volumen, páginas."
 *   ]
 * },
 * ============================================================================
 */

const BLOG_POSTS = [
  {
    id: "el-agotamiento-de-fin-de-ano-soltar-el-balance-perfecto",
    title: "El agotamiento de fin de año: soltar el balance perfecto y dar espacio a lo que sientes",
    category: "Psicología & Sociedad",
    readTime: "3 min de lectura",
    date: "Diciembre 2026",
    author: "Equipo Clínico Psicoencuentro",
    summary: "Llega diciembre y con él la presión implícita de celebrar logros y mostrar alegría. Descubre cómo validar tu cansancio y transitar el fin de año desde la aceptación.",
    content: [
      "Al acercarnos a diciembre, es común sentir que el entorno nos exige un estado constante de balance, celebración y optimismo. Las redes sociales y las reuniones sociales imponen la idea de que debemos evaluar nuestro año con una sonrisa, como si cada meta no alcanzada fuera un fallo personal y el agotamiento acumulado fuera algo que debamos ocultar. Sin embargo, este cansancio colectivo no es un defecto individual, sino una respuesta humana y lógica ante doce meses de demandas laborales, emocionales y cotidianas.",
      "Desde la psicología clínica y enfoques como la Terapia de Aceptación y Compromiso (ACT), comprendemos que forzarnos a experimentar una felicidad prefabricada suele generar el efecto contrario: incrementa la frustración y el malestar interior. Cuando intentamos reprimir la fatiga o la tristeza para encajar en las expectativas festivas, sobrecargamos nuestro sistema nervioso. Sentir nostalgia, cansancio o cierta incertidumbre ante el futuro es tan válido y humano como sentir alegría.",
      "El hábito de realizar un balance anual riguroso suele activar sesgos donde evaluamos con más dureza los tropiezos que los aprendizajes sutiles. La rumiación sobre lo que faltó por concretar consume valiosa energía mental y nos distrae del presente, dificultando el descanso reparador que nuestro cuerpo realmente necesita. Exigirnos un cierre de año impecable solo añade un peso innecesario a una mente que ya busca desconectar y descansar.",
      "Transitar estas semanas con mayor amabilidad implica soltar la necesidad de cumplir con las expectativas ajenas y darle lugar a tu experiencia real. Abrir espacio a lo que sientes hoy —sin juzgarlo ni intentar disfrazarlo— te permite recuperar tu propio ritmo. Si notas que la carga emocional sobrepasa tus herramientas, el acompañamiento terapéutico siempre puede ofrecerte un lugar seguro para procesar tu vivencia desde la autocompasión y la autenticidad."
    ],
    references: [
      "Nolen–Hoeksema, S., Wisco, B. E., & Lyubomirsky, S. (2008). Rethinking Rumination. Perspectives on Psychological Science, 3(5), 400-424.",
      "Darling‐Hammond, L., et al. (2019). Implications for educational practice of the science of learning and development. Applied Developmental Science, 24(2), 97-140."
    ]
  },
  {
    id: "neuroplasticidad-cerebro",
    title: "Neuroplasticidad: El superpoder de rediseñar tu propio cerebro",
    category: "Neurociencias & Hábitos",
    readTime: "4 min de lectura",
    date: "Septiembre 2026",
    author: "Equipo Clínico Psicoencuentro",
    summary: "Durante décadas se creyó que el cerebro adulto era inmutable. La neurociencia moderna demuestra que podemos moldear conscientemente nuestras conexiones hacia la calma y la resiliencia.",
    content: [
      "Durante décadas se creyó que nacíamos con un número fijo de neuronas y que, al llegar a la adultez, nuestro cerebro estaba prácticamente 'cableado' de forma definitiva. Si eras una persona ansiosa o pesimista, la creencia popular dictaba que estabas condenado a serlo siempre. Afortunadamente, la neurociencia moderna ha derribado este mito gracias al concepto de neuroplasticidad.",
      "El cerebro no es de piedra; es más bien maleable y dinámico. Tiene la asombrosa capacidad de reorganizarse, crear nuevas conexiones e incluso generar nuevas neuronas (neurogénesis) a lo largo de toda la vida en respuesta a nuestras experiencias, pensamientos y conductas.",
      "Lo verdaderamente revolucionario es la neuroplasticidad autodirigida. Esto significa que tú, de manera consciente, puedes moldear tu estructura cerebral. Cuando practicas la meditación mindfulness, aprendes una nueva habilidad o te esfuerzas en terapia por reestructurar un pensamiento recurrente, estás debilitando los circuitos del estrés crónico y fortaleciendo las autopistas neuronales de la resiliencia y la calma.",
      "No cambiamos nuestro pasado, pero sí la forma en que nuestro cerebro procesa el presente. El cambio mental no es solo una idea abstracta: es un proceso biológico tangible."
    ],
    references: [
      "Shaffer, J. (2016). Neuroplasticity and Clinical Practice: Building Brain Power for Health. Frontiers in Psychology, 7, 1118.",
      "Tang, Y. Y., Hölzel, B. K., & Posner, M. I. (2015). The neuroscience of mindfulness meditation. Nature Reviews Neuroscience, 16(4), 213-225."
    ]
  },
  {
    id: "ansiedad-o-digestion",
    title: "¿Ansiedad o digestión? El fascinante diálogo entre tu intestino y tu mente",
    category: "Psicología & Salud Integral",
    readTime: "5 min de lectura",
    date: "Agosto 2026",
    author: "Equipo Clínico Psicoencuentro",
    summary: "¿Mariposas en el estómago o digestión pesada en días de estrés? Conoce el eje intestino-cerebro y por qué el 90% de la serotonina se produce en tu sistema digestivo.",
    content: [
      "¿Alguna vez has sentido 'mariposas' en el estómago al estar nervioso? ¿O tal vez tu digestión se complica cuando pasas por una época de alta exigencia? No es una coincidencia ni una simple metáfora. Hoy sabemos que tu intestino y tu cerebro están en una conversación permanente a través de lo que la ciencia denomina el eje intestino-cerebro.",
      "Tradicionalmente pensábamos que el cerebro emitía todas las órdenes sin réplica. Sin embargo, investigaciones recientes han revelado que cerca del 90% de las fibras del nervio vago llevan información bidireccional, especialmente desde el intestino hacia el cerebro. Además, los microorganismos que habitan en tu sistema digestivo (la microbiota) son auténticas fábricas de neurotransmisores: producen cerca del 90-95% de la serotonina periférica del organismo, clave en la regulación del estado anímico.",
      "Cuando experimentamos estrés crónico, la composición de esta microbiota se altera, lo que incrementa la respuesta inflamatoria y envía señales de alerta constante al sistema nervioso central, intensificando síntomas de ansiedad o desánimo.",
      "La salud mental y el bienestar físico van de la mano. En terapia abordamos la mente sin descuidar el descanso, el movimiento y los hábitos diarios que sustentan el equilibrio emocional."
    ],
    references: [
      "Cryan, J. F., et al. (2019). The Microbiota-Gut-Brain Axis. Physiological Reviews, 99(4), 1877-2013.",
      "Valles-Colomer, M., et al. (2019). The neuroactive potential of the human gut microbiota in quality of life and depression. Nature Microbiology, 4(4), 623-632."
    ]
  },
  {
    id: "dopamina-en-el-bolsillo",
    title: "Dopamina en el bolsillo: Qué le hace el scroll infinito a tu cerebro",
    category: "Salud Digital & Atención",
    readTime: "4 min de lectura",
    date: "Julio 2026",
    author: "Equipo Clínico Psicoencuentro",
    summary: "¿Abres una red social por cinco minutos y pasa una hora? Descubre los programas de refuerzo variable que capturan tu atención y cómo recuperar tu capacidad de enfoque.",
    content: [
      "Levanta la mano si has abierto una red social 'solo por cinco minutos' y, de repente, ha transcurrido una hora entera. No te sientas culpable; no es una simple falta de fuerza de voluntad. Estamos interactuando con plataformas diseñadas específicamente con principios de psicología conductual para activar el sistema de recompensa del cerebro.",
      "El gran protagonista aquí es la dopamina, un neurotransmisor que suele asociarse al placer, pero cuya función primordial es la anticipación, la motivación y la búsqueda de novedad. Cuando deslizas el dedo hacia abajo para actualizar la pantalla, tu cerebro experimenta lo que denominamos un programa de reforzamiento variable (el mismo principio que opera en los juegos de azar). Al no saber si el siguiente estímulo será irrelevante o fascinante, el cerebro segrega dopamina ante la mera expectativa.",
      "El impacto de este estímulo constante no se limita al tiempo invertido. Investigaciones contemporáneas indican que la sobreestimulación digital altera nuestros umbrales de atención y disminuye la tolerancia al silencio o al aburrimiento productivo. Cuando acostumbramos al cerebro a dosis rápidas y continuas de gratificación inmediata, las actividades cotidianas más pausadas (como leer, estudiar o simplemente conversar) empiezan a percibirse tediosas.",
      "Encontrar equilibrio no implica aislarnos de la tecnología, sino aprender a establecer límites saludables y momentos de desconexión consciente para devolverle a nuestra mente su espacio de calma y concentración profunda."
    ],
    references: [
      "Haynes, T. (2018). Dopamine, Smartphones & You: A battle for your time. Science in the News, Harvard University.",
      "Small, G. W., et al. (2020). Brain health consequences of digital technology use. Dialogues in Clinical Neuroscience, 22(2), 179-187."
    ]
  },
  {
    id: "el-arte-de-conectar",
    title: "El arte de conectar: Por qué las relaciones son el mayor protector cerebral",
    category: "Relaciones & Apego",
    readTime: "5 min de lectura",
    date: "Junio 2026",
    author: "Equipo Clínico Psicoencuentro",
    summary: "Los seres humanos estamos biológicamente programados para el vínculo. La ciencia demuestra que las relaciones seguras y significativas son el factor preventivo más potente para la salud mental.",
    content: [
      "A menudo se consideran las habilidades interpersonales como meras herramientas sociales. Sin embargo, desde una perspectiva evolutiva y neurobiológica, la capacidad de conectar con los demás y construir vínculos seguros es un factor central de salud y supervivencia mental. Los seres humanos somos una especie profundamente social.",
      "Cuando experimentamos interacciones humanas de confianza —una conversación honesta, una mirada compasiva o la certeza de pertenecer a una red de apoyo—, nuestro organismo modula la respuesta de estrés. Se libera oxitocina, que actúa como amortiguador fisiológico: disminuye los niveles de cortisol y atenúa la hiperactividad de la amígdala, la estructura cerebral encargada de procesar la amenaza y el miedo.",
      "Por el contrario, la soledad no elegida o el aislamiento sostenido activan circuitos cerebrales estrechamente vinculados al dolor físico y generan estados inflamatorios persistentes. Sentirse desconectado duele a nivel biológico.",
      "Cultivar espacios de escucha activa, asertividad y expresión emocional en terapia permite reparar heridas del vínculo y construir relaciones más nutritivas y seguras en la vida diaria."
    ],
    references: [
      "Eisenberger, N. I. (2012). The pain of social disconnection: examining the shared neural underpinnings of physical and social pain. Nature Reviews Neuroscience, 13(6), 421-434.",
      "Holt-Lunstad, J., et al. (2015). Loneliness and social isolation as risk factors for mortality: a meta-analytic review. Perspectives on Psychological Science, 10(2), 227-237."
    ]
  }
];
