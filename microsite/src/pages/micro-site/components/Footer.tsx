import React from "react";
import { img } from "../../../utils/assets";
import iconFacebook from "../assert/icon-facebook.svg";
import iconX from "../assert/icon-x.svg";
import iconInstagram from "../assert/icon-instagram.svg";
import iconLinkedin from "../assert/icon-linkedin.svg";
import iconGoogle from "../assert/icon-google.svg";
import iconYoutube from "../assert/icon-youtube.svg";

interface FooterProps {
  className?: string;
}

const Footer: React.FC<FooterProps> = ({ className }) => {
  return (
    <footer className={["microsite-footer", className].filter(Boolean).join(" ")}>
      <div className="container mx-auto px-6">
        <div className="microsite-footer-main">
          <div className="microsite-footer-brand-wrap">
            <img
              src={img("re-ai-full-logo.svg")}
              alt="REINVENTION.AI"
              className="microsite-footer-brand-logo"
            />
          </div>

          <div className="microsite-footer-links-grid">
            <div className="microsite-footer-column">
              <h3 className="microsite-footer-heading">Quick Links</h3>
              <a href="#">Digital Core</a>
              <a href="#">Cybersecurity</a>
              <a href="#">Finance</a>
              <a href="#">Industry & Enterprise</a>
              <a href="#">Song</a>
              <a href="#">Supply Chain & Engineering</a>
              <a href="#">Talent</a>
            </div>

            <div className="microsite-footer-column">
              <h3 className="microsite-footer-heading">Company</h3>
              <a href="#">Learn</a>
              <a href="#">Why Reinvent.ai</a>
              <a href="#">Press</a>
              <a href="#">Contact</a>
            </div>

            <div className="microsite-footer-column">
              <h3 className="microsite-footer-heading">Support</h3>
              <a href="#">Help Center</a>
              <a href="#">Community</a>
              <a href="#">Technical Support</a>
              <a href="#">Accessibility</a>
            </div>

            <div className="microsite-footer-column">
              <h3 className="microsite-footer-heading">Legal</h3>
              <a href="#">Privacy Policy</a>
              <a href="#">Terms of Service</a>
              <a href="#">Cookie Policy</a>
            </div>
          </div>
        </div>

        <div className="microsite-footer-bottom">
          <p>© 2026 Reinvention.ai. All rights reserved.</p>
          <div className="microsite-footer-socials" aria-label="Social links">
            <a href="#" aria-label="Facebook">
              <img src={iconFacebook} alt="" aria-hidden="true" loading="lazy" />
            </a>
            <a href="#" aria-label="X">
              <img src={iconX} alt="" aria-hidden="true" loading="lazy" />
            </a>
            <a href="#" aria-label="Instagram">
              <img src={iconInstagram} alt="" aria-hidden="true" loading="lazy" />
            </a>
            <a href="#" aria-label="LinkedIn">
              <img src={iconLinkedin} alt="" aria-hidden="true" loading="lazy" />
            </a>
            <a href="#" aria-label="Google">
              <img src={iconGoogle} alt="" aria-hidden="true" loading="lazy" />
            </a>
            <a href="#" aria-label="YouTube">
              <img src={iconYoutube} alt="" aria-hidden="true" loading="lazy" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
