//! O vidro do Windows na janela principal (1/12, o C4 do PLANO-FEEDBACK; a maquete é a
//! `docs/janela-do-pc-maquete.html`, e o João escolheu as duas opções com o Off de origem).
//!
//! - **O que é**: o material que o próprio Windows pinta por trás da janela, pedido pelos
//!   efeitos de janela do Tauri. O Mica tinge-a com o papel de parede (só no Windows 11);
//!   o Acrylic desfoca o que está mesmo atrás (Windows 10 e 11; o Tauri avisa que fica
//!   lento a arrastar e a redimensionar no 10 e no 11 de 2021, o build 22000). Não é um
//!   `backdrop-filter` da página: a página só deixa de pintar o fundo (`data-vidro`).
//! - **Off é o de hoje, igual**: a janela só nasce transparente quando o efeito guardado
//!   está ligado. Desligado, nasce opaca, com o `background_color(9, 9, 13)` de sempre.
//!   Por isso ligar um efeito com a janela opaca pede reiniciar a app (`vidro_definir`
//!   devolve `aplicado: false`, e a página oferece o "Restart"); com ela transparente,
//!   trocar de efeito ou desligar é na hora.
//! - **Onde se guarda**: `vidro.txt` na pasta de dados da app ("mica", "acrylic"; sem
//!   ficheiro é Off). É do aparelho: um Windows 10 não tem o Mica de um 11.

use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};

use serde_json::{json, Value};
use tauri::window::{Color, Effect, EffectsBuilder};
use tauri::utils::config::WindowEffectsConfig;
use tauri::{AppHandle, Manager, WebviewWindow};

const FICHEIRO: &str = "vidro.txt";
/// O primeiro build do Windows 11: daqui para cima há Mica.
const PRIMEIRO_BUILD_DO_11: u32 = 22_000;

/// A janela principal nasceu transparente (só assim o efeito se vê e se troca na hora).
static TRANSPARENTE: AtomicBool = AtomicBool::new(false);

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Efeito {
    Off,
    Mica,
    Acrylic,
}

impl Efeito {
    /// O que se lê do ficheiro ou da página. Um valor estranho é Off.
    pub fn de(texto: &str) -> Efeito {
        match texto.trim() {
            "mica" => Efeito::Mica,
            "acrylic" => Efeito::Acrylic,
            _ => Efeito::Off,
        }
    }

    pub fn nome(self) -> &'static str {
        match self {
            Efeito::Off => "off",
            Efeito::Mica => "mica",
            Efeito::Acrylic => "acrylic",
        }
    }
}

/// Os efeitos que este Windows tem, pelo build: o Mica só no 11.
pub fn suportados(build: u32) -> Vec<&'static str> {
    if build >= PRIMEIRO_BUILD_DO_11 { vec!["mica", "acrylic"] } else { vec!["acrylic"] }
}

/// O efeito, se este Windows o tem; senão Off (um Mica guardado num Windows 10).
pub fn possivel(efeito: Efeito, build: u32) -> Efeito {
    if suportados(build).contains(&efeito.nome()) { efeito } else { Efeito::Off }
}

/// O pedido ao Tauri. Off não pede nada. O Mica é o escuro (a app é escura, seja qual
/// for o tema do Windows). A cor do Acrylic só conta no Windows 10 (no 11 o material é
/// o do sistema): um cinzento escuro, para o texto se ler por cima.
pub fn configuracao(efeito: Efeito) -> Option<WindowEffectsConfig> {
    match efeito {
        Efeito::Off => None,
        Efeito::Mica => Some(EffectsBuilder::new().effect(Effect::MicaDark).build()),
        Efeito::Acrylic => Some(EffectsBuilder::new().effect(Effect::Acrylic).color(Color(18, 18, 22, 140)).build()),
    }
}

/// O build do Windows (o `CurrentBuildNumber` do registo). 0 se não se ler.
pub fn build_do_windows() -> u32 {
    use windows::core::HSTRING;
    use windows::Win32::Foundation::ERROR_SUCCESS;
    use windows::Win32::System::Registry::{RegGetValueW, HKEY_LOCAL_MACHINE, RRF_RT_REG_SZ};
    let sub = HSTRING::from(r"SOFTWARE\Microsoft\Windows NT\CurrentVersion");
    let nome = HSTRING::from("CurrentBuildNumber");
    let mut dados = [0u16; 32];
    let mut tamanho = (dados.len() * 2) as u32;
    let ok = unsafe {
        RegGetValueW(HKEY_LOCAL_MACHINE, &sub, &nome, RRF_RT_REG_SZ, None, Some(dados.as_mut_ptr().cast()), Some(&mut tamanho))
    } == ERROR_SUCCESS;
    if !ok {
        return 0;
    }
    String::from_utf16_lossy(&dados).trim_end_matches('\0').trim().parse().unwrap_or(0)
}

fn caminho(app: &AppHandle) -> Option<PathBuf> {
    let pasta = app.path().app_data_dir().ok()?;
    fs::create_dir_all(&pasta).ok()?;
    Some(pasta.join(FICHEIRO))
}

/// O efeito guardado, já filtrado pelo que este Windows tem.
pub fn guardado(app: &AppHandle) -> Efeito {
    let texto = caminho(app).and_then(|c| fs::read_to_string(c).ok()).unwrap_or_default();
    possivel(Efeito::de(&texto), build_do_windows())
}

fn guardar(app: &AppHandle, efeito: Efeito) -> Result<(), String> {
    let c = caminho(app).ok_or("Sem pasta de dados.")?;
    if efeito == Efeito::Off {
        let _ = fs::remove_file(c);
        Ok(())
    } else {
        fs::write(c, efeito.nome()).map_err(|e| e.to_string())
    }
}

/// Ao criar a janela principal (`main.rs`): o efeito, se a janela vai nascer transparente.
pub fn ao_criar(app: &AppHandle) -> Option<WindowEffectsConfig> {
    let cfg = configuracao(guardado(app));
    TRANSPARENTE.store(cfg.is_some(), Ordering::SeqCst);
    cfg
}

/// O que a página precisa: o que este Windows tem, o efeito guardado, e se se vê já.
#[tauri::command]
pub fn vidro_ler(app: AppHandle) -> Value {
    let build = build_do_windows();
    json!({
        "suportados": suportados(build),
        "ativo": guardado(&app).nome(),
        "transparente": TRANSPARENTE.load(Ordering::SeqCst),
    })
}

/// Guarda o efeito e aplica-o, se a janela o deixa. `aplicado: false` quer dizer que só
/// se vê depois de reiniciar (a janela nasceu opaca).
#[tauri::command]
pub fn vidro_definir(janela: WebviewWindow, efeito: String) -> Result<Value, String> {
    if janela.label() != "main" {
        return Err("Pedido inválido.".into());
    }
    let efeito = possivel(Efeito::de(&efeito), build_do_windows());
    guardar(janela.app_handle(), efeito)?;
    if !TRANSPARENTE.load(Ordering::SeqCst) {
        return Ok(json!({ "aplicado": efeito == Efeito::Off }));
    }
    janela.set_effects(configuracao(efeito)).map_err(|e| e.to_string())?;
    Ok(json!({ "aplicado": true }))
}

/// "Restart" da definição: a app volta a abrir, já com a janela transparente.
#[tauri::command]
pub fn vidro_reiniciar(app: AppHandle) {
    crate::registo::linha("vidro: a reiniciar para ligar o efeito");
    app.restart();
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn le_o_que_se_guarda_e_o_resto_e_off() {
        assert_eq!(Efeito::de("mica"), Efeito::Mica);
        assert_eq!(Efeito::de("acrylic\n"), Efeito::Acrylic);
        assert_eq!(Efeito::de(""), Efeito::Off);
        assert_eq!(Efeito::de("glass"), Efeito::Off);
        for e in [Efeito::Off, Efeito::Mica, Efeito::Acrylic] {
            assert_eq!(Efeito::de(e.nome()), e);
        }
    }

    #[test]
    fn o_mica_so_no_windows_11() {
        assert_eq!(suportados(19_045), vec!["acrylic"]);
        assert_eq!(suportados(22_000), vec!["mica", "acrylic"]);
        assert_eq!(possivel(Efeito::Mica, 19_045), Efeito::Off, "um Mica guardado num Windows 10 é Off");
        assert_eq!(possivel(Efeito::Acrylic, 19_045), Efeito::Acrylic);
        assert_eq!(possivel(Efeito::Mica, 26_100), Efeito::Mica);
    }

    #[test]
    fn off_nao_pede_nada_ao_windows() {
        assert!(configuracao(Efeito::Off).is_none());
        assert_eq!(configuracao(Efeito::Mica).unwrap().effects, vec![Effect::MicaDark]);
        assert_eq!(configuracao(Efeito::Acrylic).unwrap().effects, vec![Effect::Acrylic]);
    }
}
