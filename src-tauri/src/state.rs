use std::ops::Deref;
use std::path::PathBuf;
use kagenime_core::KagenimeCore;

pub struct AppState {
    pub core: KagenimeCore,
}

impl AppState {
    pub fn new(
        db_path: Option<PathBuf>,
        downloads_dir: Option<PathBuf>,
    ) -> Result<Self, Box<dyn std::error::Error + Send + Sync>> {
        Ok(Self {
            core: KagenimeCore::new(db_path, downloads_dir)?,
        })
    }
}

impl Deref for AppState {
    type Target = KagenimeCore;

    fn deref(&self) -> &Self::Target {
        &self.core
    }
}
