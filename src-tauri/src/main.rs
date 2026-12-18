// Sem janela de console no app empacotado.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    vertigos_lib::run()
}
