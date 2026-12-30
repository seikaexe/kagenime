fn main() {
    // NDK r27 needs explicit linker alignment for Android devices using 16 KiB pages.
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("android") {
        println!("cargo:rustc-link-arg-cdylib=-Wl,-z,max-page-size=16384");
        println!("cargo:rustc-link-arg-cdylib=-Wl,-z,common-page-size=16384");
    }
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("ios") {
        println!("cargo:rerun-if-changed=mobile/LegacyImport.m");
        println!("cargo:rustc-link-lib=framework=WebKit");
        cc::Build::new()
            .file("mobile/LegacyImport.m")
            .flag("-fobjc-arc")
            .compile("kagenime_legacy");
    }
    tauri_build::build()
}
