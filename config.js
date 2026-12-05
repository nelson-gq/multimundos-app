// Multimundos - conexión a la base en la nube (Supabase)
// La clave "publishable" está pensada para ir dentro del programa: los permisos reales
// los controla el servidor (ver supabase/esquema.sql).
window.MM_CONFIG = {
  supabaseUrl: 'https://kyajspbnhlbrzhquewrm.supabase.co',
  supabaseKey: 'sb_publishable_M6yyVhMSlz9hIKIFgjVB5Q__hg8TZw2',
  // Los usuarios ingresan con un nombre corto; internamente la cuenta es usuario@dominioUsuarios
  dominioUsuarios: 'usuarios.multimundos.app',
};
