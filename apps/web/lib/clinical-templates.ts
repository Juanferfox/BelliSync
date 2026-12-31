import type { FormSchemaV2 } from "@/lib/form-schema";

/**
 * Catálogo de plantillas predefinidas que un tenant puede sembrar con un clic
 * desde Ajustes → Formularios. Se identifican por `key` (guardado en
 * `form_templates.builtin_key`), la instalación explícita no sobrescribe las adaptaciones del tenant.
 */
export type BuiltinTemplate = {
  key: string;
  name: string;
  description: string;
  appliesTo: "client" | "booking" | "intake";
  schema: FormSchemaV2;
};

/** Historia clínica estética corporal — transcrita del formato en papel. */
const HISTORIA_CORPORAL: BuiltinTemplate = {
  key: "historia-clinica-corporal",
  name: "Historia clínica estética corporal",
  description:
    "Valoración corporal completa: antecedentes, hábitos, medidas, control de sesiones y fotografías de antes y después.",
  appliesTo: "client",
  schema: {
    version: 2,
    sections: [
      {
        id: "paciente",
        title: "1. Datos del paciente",
        respondent: "reception",
        fields: [
          { key: "nombre", label: "Nombre completo", type: "text", required: true, prefill: "client.name" },
          { key: "documento", label: "Documento de identidad", type: "text", required: true, prefill: "client.document" },
          { key: "fecha_nacimiento", label: "Fecha de nacimiento", type: "date", prefill: "client.dob" },
          { key: "edad", label: "Edad", type: "number", prefill: "client.age" },
          { key: "telefono", label: "Teléfono", type: "phone", prefill: "client.phone" },
          { key: "email", label: "Correo electrónico", type: "email", prefill: "client.email" },
          { key: "direccion", label: "Dirección", type: "text", width: "full", prefill: "client.address" },
          { key: "eps", label: "EPS", type: "text" },
          {
            key: "rh",
            label: "RH / Grupo sanguíneo",
            type: "select",
            options: ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"],
          },
          { key: "contacto_emergencia", label: "Contacto de emergencia", type: "text" },
          { key: "telefono_emergencia", label: "Teléfono de emergencia", type: "phone" },
          { key: "fecha_valoracion", label: "Fecha de valoración", type: "date", required: true, prefill: "today" },
          { key: "hora_valoracion", label: "Hora", type: "time" },
        ],
      },
      {
        id: "motivo",
        title: "2. Motivo de consulta y objetivo corporal",
        respondent: "client",
        fields: [
          {
            key: "motivo_consulta",
            label: "Motivo de consulta",
            type: "textarea",
            width: "full",
            required: true,
            placeholder: "¿Qué busca la paciente? Zonas de interés, expectativas…",
          },
          {
            key: "objetivo_corporal",
            label: "Objetivo corporal",
            type: "textarea",
            width: "full",
            placeholder: "Resultado esperado y plazo estimado",
          },
        ],
      },
      {
        id: "antecedentes",
        title: "3. Antecedentes personales",
        respondent: "client",
        description: "Marca todo lo que aplique. Los antecedentes marcados pueden contraindicar procedimientos.",
        fields: [
          {
            key: "antecedentes",
            label: "Antecedentes",
            type: "checkgroup",
            width: "full",
            options: [
              "Hipertensión",
              "Diabetes",
              "Enfermedades cardíacas",
              "Epilepsia",
              "Problemas circulatorios",
              "Varices",
              "Trombosis",
              "Lupus",
              "Cáncer",
              "Tiroides",
              "Trastornos hormonales",
              "Asma",
              "Embarazo",
              "Lactancia",
              "Implantes metálicos",
              "Marcapasos",
              "Cirugías estéticas",
              "Liposucción",
              "Medicamentos actuales",
              "Anticoagulantes",
              "Retinoides",
              "Alergias",
              "Problemas renales",
              "Problemas hepáticos",
            ],
          },
          {
            key: "antecedentes_otros",
            label: "Otros antecedentes relevantes",
            type: "textarea",
            width: "full",
            placeholder: "Medicamentos, alergias específicas, cirugías previas…",
          },
        ],
      },
      {
        id: "habitos",
        title: "4. Hábitos del paciente",
        respondent: "client",
        fields: [
          {
            key: "habitos",
            label: "Hábitos",
            type: "yesno",
            width: "full",
            rows: [
              "¿Consume agua adecuadamente?",
              "¿Realiza actividad física?",
              "¿Consume alcohol?",
              "¿Fuma?",
              "¿Mantiene alimentación saludable?",
              "¿Duerme las horas adecuadas?",
            ],
          },
          {
            key: "habitos_observaciones",
            label: "Observaciones de hábitos",
            type: "textarea",
            width: "full",
          },
        ],
      },
      {
        id: "valoracion",
        title: "5. Valoración corporal",
        respondent: "professional",
        fields: [
          { key: "peso", label: "Peso (kg)", type: "number" },
          { key: "talla", label: "Talla (cm)", type: "number" },
          {
            key: "imc",
            label: "IMC",
            type: "number",
            computed: { formula: "imc", from: ["peso", "talla"] },
            help: "Se calcula solo a partir de peso y talla",
          },
          {
            key: "valoracion_zonas",
            label: "Valoración por zona",
            type: "table",
            width: "full",
            minRows: 3,
            columns: [
              { key: "zona", label: "Zona" },
              { key: "medida", label: "Medida (cm)", type: "number" },
              { key: "hallazgo", label: "Hallazgo" },
              { key: "objetivo", label: "Objetivo" },
            ],
          },
          {
            key: "valoracion_observaciones",
            label: "Observaciones clínicas",
            type: "textarea",
            width: "full",
          },
        ],
      },
      {
        id: "medidas",
        title: "6. Control de medidas y evolución",
        respondent: "professional",
        description:
          "El seguimiento del tratamiento vive aquí: una fila por cada sesión, con el procedimiento aplicado y las medidas de ese día. Así se ve la evolución completa en un solo lugar.",
        fields: [
          {
            key: "control_medidas",
            label: "Evolución por sesión",
            type: "table",
            width: "full",
            minRows: 1,
            columns: [
              { key: "fecha", label: "Fecha", type: "date" },
              { key: "procedimiento", label: "Procedimiento" },
              { key: "peso", label: "Peso (kg)", type: "number" },
              { key: "cintura", label: "Cintura", type: "number" },
              { key: "abdomen_alto", label: "Abd. alto", type: "number" },
              { key: "abdomen_medio", label: "Abd. medio", type: "number" },
              { key: "abdomen_bajo", label: "Abd. bajo", type: "number" },
              { key: "cadera", label: "Cadera", type: "number" },
            ],
          },
          {
            key: "medidas_observaciones",
            label: "Observaciones de la evolución",
            type: "textarea",
            width: "full",
            placeholder: "Cómo ha respondido la paciente, ajustes al protocolo…",
          },
        ],
      },
      {
        id: "procedimientos",
        title: "7. Procedimientos / tratamientos",
        respondent: "professional",
        fields: [
          {
            key: "procedimientos",
            label: "Procedimientos indicados",
            type: "checkgroup",
            width: "full",
            options: [
              "Maderoterapia",
              "Radiofrecuencia",
              "Cavitación",
              "Drenaje linfático",
              "Masaje reductivo",
              "Postoperatorio",
              "Detox iónico",
              "Termolipólisis",
              "Corrientes rusas",
              "Tensamax",
              "Hidrolipoclasia",
              "Manta térmica",
              "Fajón",
            ],
          },
          { key: "procedimientos_otro", label: "Otro, ¿cuál?", type: "text", width: "full" },
        ],
      },
      {
        id: "fotos",
        title: "8. Fotografías",
        respondent: "client",
        description: "Registro visual del antes y el después, sujeto a autorización expresa para seguimiento.",
        fields: [
          {
            key: "autoriza_fotos",
            label: "La paciente autoriza el registro fotográfico con fines de seguimiento clínico",
            type: "select",
            required: true,
            options: ["Autoriza", "No autoriza"],
            width: "full",
          },
          { key: "fotografias", label: "Fotografías", type: "photos", width: "full", max: 12, showWhen: { field: "autoriza_fotos", equals: "Autoriza" } },
          { key: "autoriza_publicidad", label: "Uso de fotografías en publicidad y redes sociales (opcional e independiente del registro clínico)", type: "select", options: ["Autoriza", "No autoriza"], width: "full" },
        ],
      },
      {
        id: "recomendaciones",
        title: "9. Recomendaciones",
        respondent: "professional",
        fields: [
          {
            key: "recomendaciones",
            label: "Recomendaciones entregadas",
            type: "checkgroup",
            width: "full",
            options: [
              "Mantener hidratación adecuada",
              "Evitar alcohol posterior al tratamiento",
              "Realizar actividad física",
              "Mantener alimentación saludable",
              "Evitar exposición solar",
              "Continuar cuidados en casa",
              "Uso de faja según indicación",
            ],
          },
          {
            key: "recomendaciones_otras",
            label: "Otras recomendaciones",
            type: "textarea",
            width: "full",
          },
        ],
      },
    ],
  },
};

/** Historia clínica facial — misma estructura, campos propios del rostro. */
const HISTORIA_FACIAL: BuiltinTemplate = {
  key: "historia-clinica-facial",
  name: "Valoración inicial estética facial",
  description:
    "Ficha de valoración inicial facial: datos personales, antecedentes, evaluación profesional de la piel, plan y seguimiento. Separada del consentimiento por atención.",
  appliesTo: "client",
  schema: {
    version: 2,
    revision: 2,
    sections: [
      {
        id: "paciente",
        title: "1. Datos del paciente",
        respondent: "reception",
        fields: [
          { key: "nombre", label: "Nombre completo", type: "text", required: true, prefill: "client.name" },
          { key: "documento", label: "Documento de identidad", type: "text", required: true, prefill: "client.document" },
          { key: "fecha_nacimiento", label: "Fecha de nacimiento", type: "date", prefill: "client.dob" },
          { key: "edad", label: "Edad", type: "number", prefill: "client.age" },
          { key: "telefono", label: "Teléfono", type: "phone", prefill: "client.phone" },
          { key: "email", label: "Correo electrónico", type: "email", prefill: "client.email" },
          { key: "direccion", label: "Dirección", type: "text", width: "full", prefill: "client.address" },
          { key: "ocupacion", label: "Ocupación", type: "text" },
          { key: "como_se_entero", label: "¿Cómo se enteró de nosotros?", type: "text" },
          { key: "fecha_valoracion", label: "Fecha de valoración", type: "date", required: true, prefill: "today" },
        ],
      },
      {
        id: "motivo",
        title: "2. Motivo de consulta",
        respondent: "client",
        fields: [
          { key: "motivo_consulta", label: "Motivo de consulta", type: "textarea", width: "full", required: true },
        ],
      },
      {
        id: "piel",
        title: "3. Valoración de la piel",
        respondent: "professional",
        fields: [
          {
            key: "tipo_piel",
            label: "Tipo de piel",
            type: "select",
            options: ["Normal", "Seca", "Grasa", "Mixta", "Sensible", "Deshidratada"],
          },
          {
            key: "fototipo",
            label: "Fototipo (Fitzpatrick)",
            type: "select",
            options: ["I — Muy clara", "II — Clara", "III — Intermedia", "IV — Morena", "V — Morena oscura", "VI — Muy oscura"],
          },
          {
            key: "alteraciones",
            label: "Alteraciones observadas",
            type: "checkgroup",
            width: "full",
            options: [
              "Acné activo",
              "Cicatrices de acné",
              "Melasma",
              "Manchas solares",
              "Rosácea",
              "Cuperosis",
              "Arrugas finas",
              "Arrugas profundas",
              "Flacidez",
              "Poros dilatados",
              "Ojeras",
              "Bolsas palpebrales",
              "Deshidratación",
              "Descamación",
              "Sebo aumentado",
              "Comedones abiertos (puntos negros)",
              "Comedones cerrados (puntos blancos)",
            ],
          },
          { key: "firmeza", label: "Firmeza de la piel", type: "select", options: ["Conservada", "Disminuida"] },
          { key: "observacion_zonas", label: "Observación facial por zonas", type: "table", width: "full", minRows: 1,
            help: "Registra la zona evaluada y su hallazgo. Puedes agregar filas según la valoración.",
            columns: [{ key: "zona", label: "Zona" }, { key: "hallazgo", label: "Hallazgo" }] },
          { key: "piel_observaciones", label: "Observaciones generales de la piel", type: "textarea", width: "full" },
        ],
      },
      {
        id: "antecedentes",
        title: "4. Antecedentes",
        respondent: "client",
        reusable: true,
        fields: [
          {
            key: "antecedentes",
            label: "Antecedentes",
            type: "checkgroup",
            width: "full",
            options: [
              "Embarazo",
              "Lactancia",
              "Isotretinoína (último año)",
              "Herpes labial recurrente",
              "Queloides",
              "Alergias cutáneas",
              "Tiroides",
              "Diabetes",
              "Anticoagulantes",
              "Toxina botulínica previa",
              "Rellenos dérmicos previos",
            ],
          },
          { key: "alergias", label: "¿Tiene alergias conocidas?", type: "select", options: ["Sí", "No"], required: true },
          { key: "alergias_detalle", label: "Indique alergias y reacciones", type: "textarea", width: "full", required: true, showWhen: { field: "alergias", equals: "Sí" } },
          { key: "enfermedades_piel", label: "¿Tiene enfermedades de la piel?", type: "select", options: ["Sí", "No"] },
          { key: "enfermedades_piel_detalle", label: "Indique las enfermedades de la piel", type: "textarea", width: "full", showWhen: { field: "enfermedades_piel", equals: "Sí" } },
          { key: "enfermedades_sistemicas", label: "¿Tiene enfermedades sistémicas?", type: "select", options: ["Sí", "No"] },
          { key: "enfermedades_sistemicas_detalle", label: "Indique las enfermedades sistémicas", type: "textarea", width: "full", showWhen: { field: "enfermedades_sistemicas", equals: "Sí" } },
          { key: "medicacion_actual", label: "¿Usa medicamentos o productos dermatológicos actualmente?", type: "select", options: ["Sí", "No"], width: "full" },
          { key: "medicamentos", label: "Medicamentos y productos dermatológicos actuales", type: "textarea", width: "full", showWhen: { field: "medicacion_actual", equals: "Sí" } },
          { key: "embarazo", label: "¿Está en embarazo?", type: "select", options: ["Sí", "No"] },
          { key: "lactancia", label: "¿Está en periodo de lactancia?", type: "select", options: ["Sí", "No"] },
          { key: "lesiones_activas", label: "¿Presenta heridas, infección, herpes activo, quemaduras o irritación intensa?", type: "select", options: ["Sí", "No"], required: true, width: "full" },
          { key: "lesiones_detalle", label: "Describa las lesiones; aplazar procedimiento y recomendar valoración sanitaria", type: "textarea", width: "full", required: true, showWhen: { field: "lesiones_activas", equals: "Sí" } },
          { key: "antecedentes_otros", label: "Otros antecedentes", type: "textarea", width: "full" },
        ],
      },
      {
        id: "tratamientos", title: "5. Tratamientos recientes", respondent: "client", reusable: true,
        description: "Indica los tratamientos recientes y completa fecha y detalle cuando corresponda.",
        fields: [
          { key: "reciente_limpieza_facial", label: "¿Ha recibido limpieza facial recientemente?", type: "select", options: ["Sí", "No"], width: "full" },
          { key: "reciente_limpieza_facial_fecha", label: "Fecha de limpieza facial", type: "date", showWhen: { field: "reciente_limpieza_facial", equals: "Sí" } },
          { key: "reciente_limpieza_facial_detalle", label: "Detalle de limpieza facial", type: "textarea", width: "full", showWhen: { field: "reciente_limpieza_facial", equals: "Sí" } },
          { key: "reciente_peeling", label: "¿Ha recibido peeling recientemente?", type: "select", options: ["Sí", "No"], width: "full" },
          { key: "reciente_peeling_fecha", label: "Fecha de peeling", type: "date", showWhen: { field: "reciente_peeling", equals: "Sí" } },
          { key: "reciente_peeling_detalle", label: "Detalle de peeling", type: "textarea", width: "full", showWhen: { field: "reciente_peeling", equals: "Sí" } },
          { key: "reciente_microdermoabrasion", label: "¿Ha recibido microdermoabrasión recientemente?", type: "select", options: ["Sí", "No"], width: "full" },
          { key: "reciente_microdermoabrasion_fecha", label: "Fecha de microdermoabrasión", type: "date", showWhen: { field: "reciente_microdermoabrasion", equals: "Sí" } },
          { key: "reciente_microdermoabrasion_detalle", label: "Detalle de microdermoabrasión", type: "textarea", width: "full", showWhen: { field: "reciente_microdermoabrasion", equals: "Sí" } },
          { key: "reciente_laser", label: "¿Ha recibido láser recientemente?", type: "select", options: ["Sí", "No"], width: "full" },
          { key: "reciente_laser_fecha", label: "Fecha de láser", type: "date", showWhen: { field: "reciente_laser", equals: "Sí" } },
          { key: "reciente_laser_detalle", label: "Detalle de láser", type: "textarea", width: "full", showWhen: { field: "reciente_laser", equals: "Sí" } },
          { key: "reciente_acidos_retinoides", label: "¿Ha recibido ácidos o retinoides recientemente?", type: "select", options: ["Sí", "No"], width: "full" },
          { key: "reciente_acidos_retinoides_fecha", label: "Fecha de ácidos o retinoides", type: "date", showWhen: { field: "reciente_acidos_retinoides", equals: "Sí" } },
          { key: "reciente_acidos_retinoides_detalle", label: "Detalle de ácidos o retinoides", type: "textarea", width: "full", showWhen: { field: "reciente_acidos_retinoides", equals: "Sí" } },
          { key: "reciente_otro_tratamiento", label: "¿Ha recibido otro tratamiento recientemente?", type: "select", options: ["Sí", "No"], width: "full" },
          { key: "reciente_otro_tratamiento_fecha", label: "Fecha de otro tratamiento", type: "date", showWhen: { field: "reciente_otro_tratamiento", equals: "Sí" } },
          { key: "reciente_otro_tratamiento_detalle", label: "Detalle de otro tratamiento", type: "textarea", width: "full", showWhen: { field: "reciente_otro_tratamiento", equals: "Sí" } },
          { key: "tratamientos_recientes", label: "Observaciones sobre tratamientos recientes", type: "textarea", width: "full" },
        ],
      },
      {
        id: "protocolo",
        title: "6. Productos, aparatología, plan y sesiones",
        respondent: "professional",
        fields: [
          {
            key: "productos_actuales",
            label: "Rutina / productos actuales",
            type: "textarea",
            width: "full",
          },
          { key: "productos_utilizar", label: "Productos a utilizar", type: "checkgroup", width: "full", options: ["Desmaquillante", "Limpiador", "Exfoliante", "Gel", "Tónico", "Sérum", "Mascarilla", "Crema", "Protector solar"] },
          { key: "aparatologia_utilizar", label: "Aparatología a utilizar", type: "checkgroup", width: "full", options: ["Vapor", "Paleta ultrasónica", "Alta frecuencia", "Extractor", "Otro"] },
          { key: "aparatologia_otra", label: "Otra aparatología (si corresponde)", type: "text", width: "full" },
          { key: "objetivo_tratamiento", label: "Objetivo del tratamiento", type: "textarea", width: "full" },
          { key: "protocolo_plan", label: "Protocolo y plan propuesto", type: "textarea", width: "full" },
          { key: "cuidados_plan", label: "Cuidados y recomendaciones del plan", type: "textarea", width: "full" },
          { key: "observaciones_adicionales", label: "Observaciones adicionales", type: "textarea", width: "full" },
          {
            key: "control_sesiones",
            label: "Sesiones",
            type: "table",
            width: "full",
            minRows: 4,
            columns: [
              { key: "sesion", label: "Sesión" },
              { key: "fecha", label: "Fecha", type: "date" },
              { key: "procedimiento", label: "Procedimiento" },
              { key: "observaciones", label: "Observaciones" },
            ],
          },
        ],
      },
      {
        id: "fotos",
        title: "7. Fotografías",
        respondent: "client",
        description: "Registro visual del antes y el después.",
        fields: [
          {
            key: "autoriza_fotos",
            label: "La paciente autoriza el registro fotográfico con fines de seguimiento clínico",
            type: "select",
            required: true,
            options: ["Autoriza", "No autoriza"],
            width: "full",
          },
          { key: "fotografias", label: "Fotografías", type: "photos", width: "full", max: 12, showWhen: { field: "autoriza_fotos", equals: "Autoriza" } },
          { key: "autoriza_publicidad", label: "Uso de fotografías en publicidad y redes sociales (opcional e independiente del registro clínico)", type: "select", options: ["Autoriza", "No autoriza"], width: "full" },
        ],
      },
      {
        id: "recomendaciones",
        title: "8. Recomendaciones",
        respondent: "professional",
        fields: [
          {
            key: "recomendaciones",
            label: "Recomendaciones entregadas",
            type: "checkgroup",
            width: "full",
            options: [
              "Uso diario de protector solar",
              "Evitar exposición solar directa",
              "No manipular lesiones",
              "Hidratación tópica",
              "Suspender ácidos por 48 h",
              "Continuar cuidados en casa",
            ],
          },
          { key: "recomendaciones_otras", label: "Otras recomendaciones", type: "textarea", width: "full" },
        ],
      },
    ],
  },
};

/** Consentimiento cosmético por atención, independiente de la valoración inicial. */
const CONSENTIMIENTO_LIMPIEZA_FACIAL: BuiltinTemplate = {
  key: "consentimiento-limpieza-facial",
  name: "Consentimiento informado — limpieza facial",
  description: "Registro por atención con pasos acordados, riesgos, autorizaciones fotográficas independientes y firmas de cliente y profesional.",
  appliesTo: "booking",
  schema: {
    version: 2,
    revision: 2,
    requiresSignature: true,
    signatureRoles: ["client", "professional"],
    sections: [
      {
        id: "identificacion", title: "Identificación y atención", respondent: "reception",
        description: "Este documento explica el procedimiento cosmético propuesto, sus posibles molestias y riesgos. Puede hacer preguntas y retirar su consentimiento en cualquier momento.",
        fields: [
          { key: "nombre", label: "Nombre completo", type: "text", required: true, prefill: "client.name" },
          { key: "documento", label: "Documento de identidad", type: "text", required: true, prefill: "client.document" },
          { key: "telefono", label: "Teléfono", type: "phone", prefill: "client.phone" },
          { key: "fecha_nacimiento", label: "Fecha de nacimiento", type: "date", prefill: "client.dob" },
          { key: "fecha", label: "Fecha de atención", type: "date", required: true, prefill: "today" },
          { key: "profesional", label: "Profesional responsable", type: "text", required: true },
        ],
      },
      {
        id: "pasos", title: "Procedimientos acordados", respondent: "professional",
        description: "Marque solo los pasos explicados, valorados y acordados:",
        fields: [
          { key: "pasos_cosmeticos", label: "Pasos cosméticos acordados", type: "checkgroup", width: "full", required: true,
            options: ["Limpieza y preparación", "Exfoliación cosmética", "Gel desincrustante", "Extracción manual conservadora", "Mascarilla e hidratación", "Protector solar", "Otro"] },
          { key: "otro_paso", label: "Otro paso acordado (si corresponde)", type: "text", width: "full" },
          { key: "autoriza_aparatologia", label: "¿Autoriza el uso de aparatología explicada e indicada?", type: "select", options: ["Autoriza", "No autoriza"], required: true, width: "full" },
          { key: "equipos", label: "Aparatología acordada", type: "checkgroup", options: ["Paleta ultrasónica", "Vapor ozono", "Alta frecuencia", "Hidrafacial/hidrodermoabrasión"], required: true, width: "full", showWhen: { field: "autoriza_aparatologia", equals: "Autoriza" } },
        ],
      },
      {
        id: "riesgos", title: "Posibles molestias y riesgos", respondent: "client",
        description: "Los resultados varían y no se garantizan. Puede haber enrojecimiento temporal, sensibilidad, resequedad, ardor, irritación o reacción a productos. Las extracciones pueden causar molestia, pequeñas marcas o inflamación; el vapor y la aparatología también pueden causar irritación o lesiones si no están indicados. Los pasos se ajustarán o suspenderán si no son apropiados o aparece una reacción importante.",
        fields: [{ key: "comprende_riesgos", label: "Confirmo que comprendí los riesgos explicados", type: "boolean", required: true, width: "full" }],
      },
      {
        id: "declaracion", title: "Antecedentes declarados", respondent: "client",
        description: "Declaro que informé mis alergias, condiciones de salud, medicamentos/productos dermatológicos, tratamientos recientes y si tengo heridas, infección, herpes activo, quemaduras, irritación intensa o lesiones dolorosas. Confirmo que la información entregada es veraz.",
        fields: [
          { key: "declara_antecedentes", label: "Confirmo la declaración de antecedentes", type: "boolean", required: true, width: "full" },
          { key: "observaciones", label: "Antecedentes u observaciones para esta atención", type: "textarea", width: "full" },
        ],
      },
      {
        id: "autorizacion", title: "Autorización del procedimiento", respondent: "client",
        description: "Recibí una explicación comprensible, pude resolver mis dudas y conozco los cuidados posteriores. Autorizo únicamente los pasos marcados. Puedo pedir que se detenga el procedimiento en cualquier momento. Este consentimiento no reemplaza la valoración inicial, la bioseguridad ni las obligaciones de cuidado del establecimiento.",
        fields: [
          { key: "autoriza_procedimiento", label: "Confirmo esta autorización", type: "boolean", required: true, width: "full" },
          { key: "autoriza_fotos", label: "Registro fotográfico para seguimiento clínico", type: "select", options: ["Autoriza", "No autoriza"], required: true, width: "full" },
          { key: "autoriza_publicidad", label: "Uso de fotografías en publicidad y redes sociales (independiente del seguimiento clínico)", type: "select", options: ["Autoriza", "No autoriza"], required: true, width: "full" },
        ],
      },
      {
        id: "cuidados", title: "Cuidados posteriores y nota de uso", respondent: "professional",
        description: "formato de apoyo y registro; no sustituye requisitos legales, sanitarios ni de protección de datos. Ante infección, herpes activo, quemaduras, lesiones activas o irritación intensa, aplazar y recomendar valoración sanitaria.",
        fields: [{ key: "cuidados", label: "Cuidados posteriores explicados", type: "textarea", width: "full", required: true }],
      },
    ],
  },
};

export const BUILTIN_TEMPLATES: BuiltinTemplate[] = [
  HISTORIA_CORPORAL,
  HISTORIA_FACIAL,
  CONSENTIMIENTO_LIMPIEZA_FACIAL,
];

export function getBuiltinTemplate(key: string): BuiltinTemplate | undefined {
  return BUILTIN_TEMPLATES.find((t) => t.key === key);
}
