-- Barrido de LEDs · Tang Nano 9K
-- Autor: Roly S. Gutierrez Benito · FPGAeduDesign · https://rsgbmint.github.io/en/
library ieee;
use ieee.std_logic_1164.all;

-- Verifica dos vueltas completas del barrido muestreando tras cada flanco.
entity led_sweep_tb is end entity;

architecture test of led_sweep_tb is
    constant N : positive := 6;
    constant SEQ : positive := 2 * N + 1;
    constant ACTIVE_LOW : boolean := true;
    signal clk : std_logic := '0';
    signal led : std_logic_vector(N - 1 downto 0);

    function expected(step : natural) return std_logic_vector is
        constant s : natural := step mod SEQ;
        variable p : std_logic_vector(N - 1 downto 0) := (others => '0');
    begin
        for i in 0 to N - 1 loop
            if (s < N and i >= N - s - 1) or (s > N and i < s - N) then p(i) := '1'; end if;
        end loop;
        return p;
    end function;

    function lit(value : std_logic_vector) return std_logic_vector is
    begin
        if ACTIVE_LOW then return not value; end if;
        return value;
    end function;
begin
    clk <= not clk after 5 ns;
    dut : entity work.led_sweep_top generic map (STEP_CYCLES => 2) port map (clk => clk, led => led);

    process
        variable last : std_logic_vector(N - 1 downto 0);
        variable k : natural := 1;
    begin
        wait until rising_edge(clk);
        wait for 1 ns;
        last := lit(led);
        assert last = expected(0) report "Patrón inicial incorrecto" severity failure;
        for edge in 1 to 400 loop
            exit when k = 2 * SEQ;
            wait until rising_edge(clk);
            wait for 1 ns;
            if lit(led) /= last then
                last := lit(led);
                assert last = expected(k) report "Paso " & integer'image(k) & ": patrón incorrecto" severity failure;
                k := k + 1;
            end if;
        end loop;
        assert k = 2 * SEQ report "El barrido se detuvo" severity failure;
        report "PASS: " & integer'image(k) & " pasos del barrido verificados";
        std.env.stop;
        wait;
    end process;
end architecture;
