-- Barrido de LEDs · Tang Nano 9K
-- Autor: Roly S. Gutierrez Benito · FPGAeduDesign · https://rsgbmint.github.io/en/
library ieee;
use ieee.std_logic_1164.all;

-- Top estructural: solo instancias y cables.
entity led_sweep_top is
    generic (STEP_CYCLES : positive := 4050000);  -- 0,15 s por paso
    port (clk : in std_logic; led : out std_logic_vector(5 downto 0));
end entity;

architecture structural of led_sweep_top is
    signal reset, tick : std_logic;
    signal phase : std_logic_vector(1 downto 0);
    signal lit : natural range 0 to 6;
begin
    u_reset : entity work.reset_gen
        port map (clk => clk, reset => reset);
    u_tick : entity work.tick_gen
        generic map (CYCLES => STEP_CYCLES)
        port map (clk => clk, reset => reset, tick => tick);
    u_fsm : entity work.sweep_fsm
        generic map (N => 6)
        port map (clk => clk, reset => reset, tick => tick, phase => phase, lit => lit);
    u_leds : entity work.led_pattern
        generic map (N => 6, ACTIVE_LOW => true)  -- en esta placa el LED enciende con 0
        port map (phase => phase, lit => lit, led => led);
end architecture;
